/**
 * Server-side player embed provider resolution and validation.
 *
 * Implements the Freeflix — VegaPlay Player Integration specification:
 * - Resolves titles strictly via TMDB -> IMDb ID mapping (never title-name matching).
 * - Validates every embed URL on the server with HTTPS + explicit approved origin allowlist.
 * - Keeps VegaPlay disabled in production unless explicitly authorized & enabled via
 *   `VEGAPLAY_EMBED_ENABLED=true` (respecting cross-origin embedding restrictions and never
 *   stripping headers, proxying provider pages, extracting video URLs, or injecting scripts).
 */

export type PlayerProviderId = 'vegaplay' | 'vidking';

export type PlayerEmbedResolution =
  | {
      status: 'ready';
      provider: PlayerProviderId;
      providerName: string;
      embedUrl: string;
      imdbId: string | null;
    }
  | {
      status: 'unavailable';
      provider: PlayerProviderId;
      providerName: string;
      reason:
        | 'missing_imdb_id'
        | 'provider_not_enabled'
        | 'invalid_embed_url'
        | 'embed_blocked'
        | 'title_unavailable';
      message: string;
      imdbId: string | null;
    };

const DEFAULT_VEGAPLAY_ORIGIN = 'https://vegaplay.im';
const DEFAULT_VIDKING_ORIGIN = 'https://www.vidking.net';
const IMDB_ID_PATTERN = /^tt\d+$/i;

function normalizeHttpsOrigin(raw: string | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function isVegaPlayEnabled(): boolean {
  return process.env.VEGAPLAY_EMBED_ENABLED === 'true';
}

export function getVegaPlayOrigin(): string {
  return normalizeHttpsOrigin(process.env.VEGAPLAY_ORIGIN) ?? DEFAULT_VEGAPLAY_ORIGIN;
}

/**
 * Explicit allowlist of approved HTTPS origins permitted inside the player iframe.
 * Also used to keep the `/player/*` Content-Security-Policy `frame-src` aligned.
 */
export function getApprovedPlayerOrigins(): string[] {
  const origins = new Set<string>([DEFAULT_VIDKING_ORIGIN]);

  if (isVegaPlayEnabled()) {
    origins.add(getVegaPlayOrigin());
  }

  const extra = process.env.PLAYER_ALLOWED_ORIGINS;
  if (extra) {
    for (const candidate of extra.split(',')) {
      const normalized = normalizeHttpsOrigin(candidate);
      if (normalized) origins.add(normalized);
    }
  }

  return Array.from(origins);
}

/**
 * Validates that a candidate embed URL uses HTTPS and matches the approved origin allowlist.
 */
export function validateAuthorizedEmbedUrl(
  candidateUrl: string,
  allowlist: string[] = getApprovedPlayerOrigins()
): string | null {
  try {
    const parsed = new URL(candidateUrl);
    if (parsed.protocol !== 'https:') return null;
    if (!allowlist.includes(parsed.origin)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

interface ProbeCacheEntry {
  result: 'ok' | 'blocked' | 'unavailable';
  expiresAt: number;
}

const PROBE_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const PROBE_TIMEOUT_MS = 3500;
const probeCache = new Map<string, ProbeCacheEntry>();

function isHeaderBlockingCrossOriginFrame(headers: Headers): boolean {
  const xfo = headers.get('x-frame-options')?.trim().toUpperCase();
  if (xfo && (xfo === 'DENY' || xfo === 'SAMEORIGIN')) {
    return true;
  }

  const csp = headers.get('content-security-policy');
  if (csp) {
    const directives = csp.split(';').map((d) => d.trim());
    const frameAncestors = directives.find((d) => d.toLowerCase().startsWith('frame-ancestors'));
    if (frameAncestors) {
      const value = frameAncestors.slice('frame-ancestors'.length).trim().toLowerCase();
      if (value === "'none'" || value === "'self'") {
        return true;
      }
    }
  }

  return false;
}

/**
 * Non-invasive, read-only check of the provider page's HTTP status and framing policy headers.
 * Strictly respects `X-Frame-Options` and CSP `frame-ancestors` — never proxies or strips headers.
 */
async function probeProviderEmbeddability(url: string): Promise<'ok' | 'blocked' | 'unavailable'> {
  const cached = probeCache.get(url);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
      cache: 'no-store',
    });

    if (res.status === 404 || res.status === 410 || res.status === 403) {
      const result = res.status === 403 ? 'blocked' : 'unavailable';
      probeCache.set(url, { result, expiresAt: Date.now() + PROBE_CACHE_TTL_MS });
      return result;
    }

    if (isHeaderBlockingCrossOriginFrame(res.headers)) {
      probeCache.set(url, { result: 'blocked', expiresAt: Date.now() + PROBE_CACHE_TTL_MS });
      return 'blocked';
    }

    probeCache.set(url, { result: 'ok', expiresAt: Date.now() + PROBE_CACHE_TTL_MS });
    return 'ok';
  } catch {
    // Network timeout or provider disallowing HEAD: let browser iframe handle with client fallback
    return 'ok';
  } finally {
    clearTimeout(timer);
  }
}

function buildVegaPlayEmbedUrl(
  type: 'movie' | 'tv',
  imdbId: string,
  season?: string,
  episode?: string
): string {
  const origin = getVegaPlayOrigin();
  const safeImdb = encodeURIComponent(imdbId);
  const safeSeason = encodeURIComponent(season || '1');
  const safeEpisode = encodeURIComponent(episode || '1');

  const template =
    type === 'movie'
      ? process.env.VEGAPLAY_MOVIE_EMBED_TEMPLATE?.trim() || `${origin}/watch/{imdbId}`
      : process.env.VEGAPLAY_TV_EMBED_TEMPLATE?.trim() || `${origin}/series/{imdbId}`;

  return template
    .replaceAll('{origin}', origin)
    .replaceAll('{imdbId}', safeImdb)
    .replaceAll('{season}', safeSeason)
    .replaceAll('{episode}', safeEpisode);
}

function buildVidkingEmbedUrl(
  type: 'movie' | 'tv',
  tmdbId: number,
  season?: string,
  episode?: string
): string {
  const safeId = encodeURIComponent(String(tmdbId));
  if (type === 'movie') {
    return `${DEFAULT_VIDKING_ORIGIN}/embed/movie/${safeId}?autoPlay=true&episodeSelector=true`;
  }
  const safeSeason = encodeURIComponent(season || '1');
  const safeEpisode = encodeURIComponent(episode || '1');
  return `${DEFAULT_VIDKING_ORIGIN}/embed/tv/${safeId}/${safeSeason}/${safeEpisode}?autoPlay=true&episodeSelector=true&nextEpisode=true`;
}

export async function resolvePlayerEmbed(options: {
  type: 'movie' | 'tv';
  tmdbId: number;
  imdbId: string | null;
  season?: string;
  episode?: string;
  requestedProvider?: string;
}): Promise<PlayerEmbedResolution> {
  const { type, tmdbId, imdbId, season, episode, requestedProvider } = options;
  const vegaplayEnabled = isVegaPlayEnabled();

  const desiredProvider: PlayerProviderId =
    requestedProvider === 'vegaplay'
      ? 'vegaplay'
      : requestedProvider === 'vidking'
        ? 'vidking'
        : vegaplayEnabled
          ? 'vegaplay'
          : 'vidking';

  if (desiredProvider === 'vegaplay') {
    if (!vegaplayEnabled) {
      return {
        status: 'unavailable',
        provider: 'vegaplay',
        providerName: 'VegaPlay',
        reason: 'provider_not_enabled',
        message:
          'VegaPlay embedding is currently disabled until provider authorization, supported embed URLs, and cross-origin framing permissions are verified.',
        imdbId,
      };
    }

    if (!imdbId || !IMDB_ID_PATTERN.test(imdbId)) {
      return {
        status: 'unavailable',
        provider: 'vegaplay',
        providerName: 'VegaPlay',
        reason: 'missing_imdb_id',
        message:
          'This title does not have an IMDb ID mapping on TMDB, so it cannot be matched to the provider player.',
        imdbId: null,
      };
    }

    const candidateUrl = buildVegaPlayEmbedUrl(type, imdbId, season, episode);
    const authorizedUrl = validateAuthorizedEmbedUrl(candidateUrl);
    if (!authorizedUrl) {
      return {
        status: 'unavailable',
        provider: 'vegaplay',
        providerName: 'VegaPlay',
        reason: 'invalid_embed_url',
        message: 'The configured VegaPlay embed URL failed HTTPS or approved origin validation.',
        imdbId,
      };
    }

    if (process.env.VEGAPLAY_SKIP_EMBED_PROBE !== 'true') {
      const probe = await probeProviderEmbeddability(authorizedUrl);
      if (probe === 'unavailable') {
        return {
          status: 'unavailable',
          provider: 'vegaplay',
          providerName: 'VegaPlay',
          reason: 'title_unavailable',
          message: 'This title is currently unavailable on the configured provider.',
          imdbId,
        };
      }
      if (probe === 'blocked') {
        return {
          status: 'unavailable',
          provider: 'vegaplay',
          providerName: 'VegaPlay',
          reason: 'embed_blocked',
          message:
            'The provider restricts cross-origin iframe embedding for this title. Playback cannot be displayed here.',
          imdbId,
        };
      }
    }

    return {
      status: 'ready',
      provider: 'vegaplay',
      providerName: 'VegaPlay',
      embedUrl: authorizedUrl,
      imdbId,
    };
  }

  // Existing FreePlix Vidking player route (validated with the same HTTPS + allowlist rules)
  const candidateVidkingUrl = buildVidkingEmbedUrl(type, tmdbId, season, episode);
  const authorizedVidkingUrl = validateAuthorizedEmbedUrl(candidateVidkingUrl);
  if (!authorizedVidkingUrl) {
    return {
      status: 'unavailable',
      provider: 'vidking',
      providerName: 'Vidking',
      reason: 'invalid_embed_url',
      message: 'The player embed URL could not be validated.',
      imdbId,
    };
  }

  return {
    status: 'ready',
    provider: 'vidking',
    providerName: 'Vidking',
    embedUrl: authorizedVidkingUrl,
    imdbId,
  };
}
