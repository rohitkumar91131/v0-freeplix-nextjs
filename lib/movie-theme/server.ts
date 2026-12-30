import 'server-only';
import { createHash } from 'crypto';
import { Vibrant } from 'node-vibrant/node';
import { getTMDBImageUrl, type TMDBImageSize } from '@/lib/tmdb-image';
import type { TMDBImageAsset, TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import {
  deriveMovieThemeFromPalettes,
  type ExtractedPalette,
  type ExtractedSwatch,
  type WeightedPaletteInput,
} from './colors';
import {
  MOVIE_THEME_ALGORITHM_VERSION,
  isHex,
  parseMovieTheme,
  type MediaType,
  type MovieTheme,
} from './types';
import {
  MOVIE_THEME_SUCCESS_TTL_MS,
  mongoThemeStore,
  type PersistentThemeStore,
} from './cache';

const TMDB_PATH_RE = /^\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i;
const TMDB_CDN_PREFIX = 'https://image.tmdb.org/t/p/';
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MiB hard cap per image
const MAX_LOCAL_CACHE_ENTRIES = 500;
const NEGATIVE_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes cooldown for repeated failures
const DEFAULT_BUDGET_MS = 1000;
const DEFAULT_MAX_IMAGES = 1; // Single primary image for fast MVP; up to 3 supported
const MAX_ALLOWED_IMAGES = 3;
const VIBRANT_MAX_DIMENSION = 160;
const VIBRANT_QUALITY = 5;
const VIBRANT_COLOR_COUNT = 64;

export type ThemeMediaInput = Pick<
  TMDBMovie | TMDBTVShow,
  'backdrop_path' | 'poster_path' | 'images'
> & { id?: number };

export interface GetMovieThemeOptions {
  type: MediaType;
  id: number;
  item: ThemeMediaInput;
  /** Maximum number of artwork images to sample (1..3, default 1 for fast cold SSR). */
  maxImages?: number;
  /** Total latency budget for cold generation in milliseconds (default 1000ms). */
  budgetMs?: number;
  /** TMDB CDN size to download (restricted to small w342 or w500). */
  imageSize?: Extract<TMDBImageSize, 'w342' | 'w500'>;
  /** Optional dependency injection hooks for deterministic tests. */
  store?: PersistentThemeStore | null;
  fetchImpl?: typeof fetch;
  extractPaletteImpl?: (buffer: Buffer) => Promise<ExtractedPalette | null>;
  disableLogging?: boolean;
}

interface LocalCacheEntry {
  theme: MovieTheme | null;
  expiresAt: number;
  isNegative: boolean;
}

const localCache = new Map<string, LocalCacheEntry>();
const inFlightRequests = new Map<string, Promise<MovieTheme | null>>();

export function clearLocalMovieThemeCache(): void {
  localCache.clear();
  inFlightRequests.clear();
}

export function getLocalMovieThemeCacheSize(): number {
  return localCache.size;
}

/**
 * Validates that a path is a safe, single-segment TMDB image filename.
 * Rejects URLs, traversal, query strings, extra path segments, and non-image extensions.
 */
export function isValidTMDBImagePath(path: unknown): path is string {
  if (typeof path !== 'string') return false;
  if (path.length < 6 || path.length > 128) return false;
  if (path.includes('..') || path.includes('?') || path.includes('#') || path.includes('\\')) {
    return false;
  }
  return TMDB_PATH_RE.test(path);
}

/**
 * Selects up to `maxImages` (1..3) official TMDB artwork paths in priority order:
 * 1. Primary hero `backdrop_path`
 * 2. Distinct landscape, preferably text-free entries from `images.backdrops`
 * 3. Fallback `poster_path` only when no backdrops exist
 * Never selects logos, cast profile photos, or provider icons.
 */
export function selectArtworkPaths(item: ThemeMediaInput, maxImages = DEFAULT_MAX_IMAGES): string[] {
  const limit = Math.max(1, Math.min(MAX_ALLOWED_IMAGES, Math.floor(maxImages)));
  const selected: string[] = [];
  const seen = new Set<string>();

  const pushIfValid = (candidate: unknown) => {
    if (selected.length >= limit) return;
    if (!isValidTMDBImagePath(candidate)) return;
    if (seen.has(candidate)) return;
    seen.add(candidate);
    selected.push(candidate);
  };

  pushIfValid(item.backdrop_path);

  if (selected.length < limit && Array.isArray(item.images?.backdrops)) {
    const landscapeCandidates = item.images.backdrops
      .filter((img): img is TMDBImageAsset => {
        if (!img || !isValidTMDBImagePath(img.file_path)) return false;
        if (seen.has(img.file_path)) return false;
        const isLandscape =
          (typeof img.aspect_ratio === 'number' && img.aspect_ratio >= 1.2) ||
          (typeof img.width === 'number' && typeof img.height === 'number' && img.width > img.height) ||
          (!img.width && !img.height && !img.aspect_ratio);
        return isLandscape;
      })
      .sort((a, b) => {
        // Prefer text-free backdrops (iso_639_1 == null or empty)
        const aTextFree = !a.iso_639_1 ? 1 : 0;
        const bTextFree = !b.iso_639_1 ? 1 : 0;
        if (aTextFree !== bTextFree) return bTextFree - aTextFree;

        // Gentle quality tie-break without penalizing new titles that have zero votes
        const aScore = (a.vote_average ?? 0) * Math.log10((a.vote_count ?? 0) + 2);
        const bScore = (b.vote_average ?? 0) * Math.log10((b.vote_count ?? 0) + 2);
        return bScore - aScore;
      });

    for (const candidate of landscapeCandidates) {
      if (selected.length >= limit) break;
      pushIfValid(candidate.file_path);
    }
  }

  if (selected.length === 0) {
    pushIfValid(item.poster_path);
  }

  return selected;
}

export function buildMovieThemeCacheKey(
  type: MediaType,
  tmdbId: number,
  sourcePaths: string[],
  algorithmVersion: number = MOVIE_THEME_ALGORITHM_VERSION
): string {
  const pathHash = createHash('sha256')
    .update(sourcePaths.join('|'))
    .digest('hex')
    .slice(0, 16);
  return `v${algorithmVersion}:${type}:${tmdbId}:${pathHash}`;
}

function readLocalCache(key: string): { hit: boolean; theme: MovieTheme | null; isNegative: boolean } {
  const entry = localCache.get(key);
  if (!entry) return { hit: false, theme: null, isNegative: false };
  if (entry.expiresAt <= Date.now()) {
    localCache.delete(key);
    return { hit: false, theme: null, isNegative: false };
  }
  // Refresh LRU ordering
  localCache.delete(key);
  localCache.set(key, entry);
  return { hit: true, theme: entry.theme, isNegative: entry.isNegative };
}

function writeLocalCache(key: string, theme: MovieTheme | null, ttlMs: number, isNegative: boolean): void {
  if (localCache.has(key)) {
    localCache.delete(key);
  } else if (localCache.size >= MAX_LOCAL_CACHE_ENTRIES) {
    const oldestKey = localCache.keys().next().value;
    if (oldestKey) localCache.delete(oldestKey);
  }
  localCache.set(key, {
    theme,
    expiresAt: Date.now() + ttlMs,
    isNegative,
  });
}

function parseMimeType(contentTypeHeader: string | null): string {
  if (!contentTypeHeader) return '';
  return contentTypeHeader.split(';')[0].trim().toLowerCase();
}

function isWebpBuffer(buffer: Buffer): boolean {
  return (
    buffer.byteLength >= 12 &&
    buffer[0] === 0x52 && // R
    buffer[1] === 0x49 && // I
    buffer[2] === 0x46 && // F
    buffer[3] === 0x46 && // F
    buffer[8] === 0x57 && // W
    buffer[9] === 0x45 && // E
    buffer[10] === 0x42 && // B
    buffer[11] === 0x50 // P
  );
}

async function normalizeBufferForVibrant(buffer: Buffer): Promise<Buffer> {
  if (!isWebpBuffer(buffer)) return buffer;
  try {
    const sharpMod = await import('sharp');
    const sharpFn = (sharpMod.default ?? sharpMod) as unknown as (
      input: Buffer
    ) => {
      resize: (opts: {
        width: number;
        height: number;
        fit: 'inside';
        withoutEnlargement: boolean;
      }) => { png: () => { toBuffer: () => Promise<Buffer> } };
    };
    return await sharpFn(buffer)
      .resize({
        width: VIBRANT_MAX_DIMENSION,
        height: VIBRANT_MAX_DIMENSION,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .png()
      .toBuffer();
  } catch {
    return buffer;
  }
}

async function fetchBoundedTMDBImage(
  imagePath: string,
  size: Extract<TMDBImageSize, 'w342' | 'w500'>,
  timeoutMs: number,
  fetchImpl: typeof fetch
): Promise<{ buffer: Buffer | null; errorCategory?: string }> {
  if (!isValidTMDBImagePath(imagePath)) {
    return { buffer: null, errorCategory: 'invalid_path' };
  }

  const url = getTMDBImageUrl(imagePath, size);
  if (!url || !url.startsWith(TMDB_CDN_PREFIX)) {
    return { buffer: null, errorCategory: 'invalid_url' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(50, timeoutMs));

  try {
    // Request JPEG/PNG explicitly so BunnyCDN does not auto-transcode .jpg to WebP,
    // which Jimp (used by node-vibrant/node) does not decode natively.
    const response = await fetchImpl(url, {
      method: 'GET',
      redirect: 'error',
      signal: controller.signal,
      headers: {
        Accept: 'image/jpeg,image/png',
      },
    });

    if (!response.ok) {
      return { buffer: null, errorCategory: `http_${response.status}` };
    }

    const mime = parseMimeType(response.headers.get('content-type'));
    if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
      return { buffer: null, errorCategory: 'unsupported_mime' };
    }

    const contentLengthHeader = response.headers.get('content-length');
    if (contentLengthHeader) {
      const declaredBytes = Number(contentLengthHeader);
      if (Number.isFinite(declaredBytes) && declaredBytes > MAX_IMAGE_BYTES) {
        return { buffer: null, errorCategory: 'oversized_header' };
      }
    }

    if (!response.body) {
      const arr = await response.arrayBuffer();
      if (arr.byteLength === 0 || arr.byteLength > MAX_IMAGE_BYTES) {
        return { buffer: null, errorCategory: 'oversized_body' };
      }
      return { buffer: Buffer.from(arr) };
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_IMAGE_BYTES) {
        try {
          await reader.cancel();
        } catch {
          // ignore cancel errors
        }
        return { buffer: null, errorCategory: 'oversized_stream' };
      }
      chunks.push(value);
    }

    if (totalBytes === 0) {
      return { buffer: null, errorCategory: 'empty_body' };
    }

    return { buffer: Buffer.concat(chunks, totalBytes) };
  } catch (err: unknown) {
    const isAbort =
      (err instanceof Error && err.name === 'AbortError') ||
      (typeof err === 'object' && err !== null && 'name' in err && (err as { name?: string }).name === 'AbortError');
    return { buffer: null, errorCategory: isAbort ? 'timeout' : 'fetch_error' };
  } finally {
    clearTimeout(timer);
  }
}

export async function extractVibrantPaletteFromBuffer(
  buffer: Buffer
): Promise<ExtractedPalette | null> {
  try {
    const input = await normalizeBufferForVibrant(buffer);
    const raw = await Vibrant.from(input)
      .maxDimension(VIBRANT_MAX_DIMENSION)
      .quality(VIBRANT_QUALITY)
      .maxColorCount(VIBRANT_COLOR_COUNT)
      .getPalette();

    const toSwatch = (swatch: { hex?: string; population?: number } | null | undefined): ExtractedSwatch | null => {
      if (!swatch || !isHex(swatch.hex)) return null;
      return {
        hex: swatch.hex.toLowerCase() as ExtractedSwatch['hex'],
        population: typeof swatch.population === 'number' && Number.isFinite(swatch.population) ? swatch.population : 0,
      };
    };

    const palette: ExtractedPalette = {
      Vibrant: toSwatch(raw.Vibrant),
      DarkVibrant: toSwatch(raw.DarkVibrant),
      LightVibrant: toSwatch(raw.LightVibrant),
      Muted: toSwatch(raw.Muted),
      DarkMuted: toSwatch(raw.DarkMuted),
      LightMuted: toSwatch(raw.LightMuted),
    };

    const hasAny = Object.values(palette).some(Boolean);
    return hasAny ? palette : null;
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 80) : 'unknown_decode_error';
    console.warn('[MovieTheme] decode_error:', message);
    return null;
  }
}

function logThemeEvent(
  disabled: boolean | undefined,
  payload: {
    event: string;
    mediaType: MediaType;
    tmdbId: number;
    cacheLayer?: string;
    durationMs: number;
    errorCategory?: string;
    imageCount?: number;
  }
): void {
  if (disabled) return;
  try {
    console.info('[MovieTheme]', JSON.stringify(payload));
  } catch {
    // Logging must never affect theme delivery
  }
}

/**
 * Resolves a validated dark cinematic `MovieTheme` on the server for a movie or TV show.
 * - Uses existing TMDB detail metadata (no extra TMDB API calls).
 * - Checks bounded in-memory cache, in-flight dedupe, and shared MongoDB `movieThemes` collection.
 * - Applies strict byte, MIME, redirect, dimension, and latency budgets.
 * - Always returns `null` on failure or timeout so the detail page gracefully uses its baseline UI.
 */
export async function getMovieTheme(options: GetMovieThemeOptions): Promise<MovieTheme | null> {
  const start = Date.now();
  const {
    type,
    id,
    item,
    maxImages = DEFAULT_MAX_IMAGES,
    budgetMs = DEFAULT_BUDGET_MS,
    imageSize = 'w342',
    store = mongoThemeStore,
    fetchImpl = fetch,
    extractPaletteImpl = extractVibrantPaletteFromBuffer,
    disableLogging = false,
  } = options;

  if ((type !== 'movie' && type !== 'tv') || !Number.isInteger(id) || id <= 0) {
    return null;
  }

  const sourcePaths = selectArtworkPaths(item, maxImages);
  if (sourcePaths.length === 0) {
    logThemeEvent(disableLogging, {
      event: 'skip',
      mediaType: type,
      tmdbId: id,
      durationMs: Date.now() - start,
      errorCategory: 'no_artwork',
    });
    return null;
  }

  const cacheKey = buildMovieThemeCacheKey(type, id, sourcePaths);

  // 1. Bounded local memory cache
  const local = readLocalCache(cacheKey);
  if (local.hit) {
    logThemeEvent(disableLogging, {
      event: local.isNegative ? 'negative_hit' : 'cache_hit',
      mediaType: type,
      tmdbId: id,
      cacheLayer: 'memory',
      durationMs: Date.now() - start,
    });
    return local.theme;
  }

  // 2. In-flight deduplication
  const existingFlight = inFlightRequests.get(cacheKey);
  if (existingFlight) {
    return existingFlight;
  }

  const work = (async (): Promise<MovieTheme | null> => {
    const deadline = start + Math.max(100, budgetMs);

    // 3. Shared MongoDB cache
    if (store) {
      try {
        const persisted = await store.get(cacheKey);
        const validated = parseMovieTheme(persisted);
        if (validated) {
          writeLocalCache(cacheKey, validated, MOVIE_THEME_SUCCESS_TTL_MS, false);
          logThemeEvent(disableLogging, {
            event: 'cache_hit',
            mediaType: type,
            tmdbId: id,
            cacheLayer: 'mongodb',
            durationMs: Date.now() - start,
          });
          return validated;
        }
      } catch {
        // Degrade gracefully when DB is unavailable
      }
    }

    // 4. Bounded server-side artwork fetch + palette extraction
    const weightedPalettes: WeightedPaletteInput[] = [];
    let lastErrorCategory: string | undefined;

    const weights =
      sourcePaths.length === 1
        ? [1]
        : sourcePaths.length === 2
          ? [0.75, 0.25]
          : [0.7, 0.15, 0.15];

    // Fetch up to 3 images concurrently with a shared remaining budget
    const remainingForFetch = deadline - Date.now() - 80; // reserve ~80ms for decode/quantize
    if (remainingForFetch <= 30) {
      logThemeEvent(disableLogging, {
        event: 'timeout',
        mediaType: type,
        tmdbId: id,
        durationMs: Date.now() - start,
        errorCategory: 'budget_exhausted_before_fetch',
      });
      return null;
    }

    const fetchResults = await Promise.all(
      sourcePaths.map((path) =>
        fetchBoundedTMDBImage(path, imageSize, remainingForFetch, fetchImpl)
      )
    );

    for (let i = 0; i < fetchResults.length; i++) {
      if (Date.now() >= deadline) {
        lastErrorCategory = 'budget_exceeded';
        break;
      }

      const { buffer, errorCategory } = fetchResults[i];
      if (!buffer) {
        lastErrorCategory = errorCategory || 'fetch_failed';
        continue;
      }

      const palette = await extractPaletteImpl(buffer);
      if (palette) {
        weightedPalettes.push({ palette, weight: weights[i] ?? 0.15 });
      } else {
        lastErrorCategory = 'decode_error';
      }
    }

    if (weightedPalettes.length === 0) {
      writeLocalCache(cacheKey, null, NEGATIVE_CACHE_TTL_MS, true);
      logThemeEvent(disableLogging, {
        event: 'fallback',
        mediaType: type,
        tmdbId: id,
        durationMs: Date.now() - start,
        errorCategory: lastErrorCategory || 'extraction_failed',
      });
      return null;
    }

    const derived = parseMovieTheme(deriveMovieThemeFromPalettes(weightedPalettes));
    if (!derived) {
      writeLocalCache(cacheKey, null, NEGATIVE_CACHE_TTL_MS, true);
      logThemeEvent(disableLogging, {
        event: 'fallback',
        mediaType: type,
        tmdbId: id,
        durationMs: Date.now() - start,
        errorCategory: 'derivation_failed',
      });
      return null;
    }

    // Store successful palette in local cache and shared MongoDB cache
    writeLocalCache(cacheKey, derived, MOVIE_THEME_SUCCESS_TTL_MS, false);

    if (store) {
      const now = new Date();
      const expiresAt = new Date(now.getTime() + MOVIE_THEME_SUCCESS_TTL_MS);
      await store
        .set({
          _id: cacheKey,
          mediaType: type,
          tmdbId: id,
          algorithmVersion: MOVIE_THEME_ALGORITHM_VERSION,
          sourcePaths,
          theme: derived,
          generatedAt: now,
          expiresAt,
        })
        .catch(() => {
          // Never fail the detail page if cache persistence fails
        });
    }

    logThemeEvent(disableLogging, {
      event: 'generated',
      mediaType: type,
      tmdbId: id,
      cacheLayer: 'miss',
      durationMs: Date.now() - start,
      imageCount: weightedPalettes.length,
    });

    return derived;
  })();

  inFlightRequests.set(cacheKey, work);
  try {
    return await work;
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}
