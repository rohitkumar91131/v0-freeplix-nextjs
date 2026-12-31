import 'server-only';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import {
  ACTOR_PORTRAIT_SOURCE_SIZE,
  DEFAULT_ACTOR_HERO_GLOW,
  type ActorPortraitModel,
  type PortraitAlphaBounds,
} from './types';
import { isValidTMDBProfilePath } from './identity';

export const MAX_SOURCE_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MiB download cap
export const MAX_INPUT_PIXELS = 16_000_000; // 16 MP Sharp pixel cap
export const TARGET_MAX_DIMENSION_WIDTH = 500;
export const TARGET_MAX_DIMENSION_HEIGHT = 750;
export const TARGET_WEBP_SOFT_BYTES = 200 * 1024; // 200 KB soft quality target
export const MAX_OUTPUT_WEBP_BYTES = 1024 * 1024; // 1 MiB hard cap

const ALLOWED_TMDB_HOST = 'image.tmdb.org';
const MAX_REDIRECTS = 2;

const ALLOWED_SOURCE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export interface PortraitAlphaStats {
  transparentRatio: number;
  opaqueRatio: number;
  semiTransparentRatio: number;
  foregroundCenterRatio: number;
  borderOpaqueRatio: number;
}

export interface ProcessedPortraitResult {
  buffer: Buffer;
  width: number;
  height: number;
  bytes: number;
  alphaStats: PortraitAlphaStats;
  alphaBounds?: PortraitAlphaBounds;
  glowColor?: string;
}

export type PortraitSegmenter = (
  normalizedPngBuffer: Buffer,
  options: { model: ActorPortraitModel; publicPath?: string; signal: AbortSignal }
) => Promise<Buffer>;

export interface ProcessPortraitOptions {
  profilePath: string;
  model: ActorPortraitModel;
  publicPath?: string;
  signal: AbortSignal;
  fetchImpl?: typeof fetch;
  segmenter?: PortraitSegmenter;
}

export class PortraitProcessingError extends Error {
  readonly code: string;

  constructor(code: string, message?: string) {
    super(message || code);
    this.name = 'PortraitProcessingError';
    this.code = code;
  }
}

function parseMimeType(header: string | null): string {
  if (!header) return '';
  return header.split(';')[0].trim().toLowerCase();
}

function hasSupportedRasterSignature(buf: Buffer): boolean {
  if (buf.byteLength < 12) return false;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return true;
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return true;
  }
  return false;
}

export function isWebpBuffer(buf: Buffer): boolean {
  return (
    buf.byteLength >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  );
}

function assertAllowedTMDBUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new PortraitProcessingError('INVALID_SOURCE_URL');
  }
  if (parsed.protocol !== 'https:') {
    throw new PortraitProcessingError('DISALLOWED_URL_SCHEME');
  }
  if (parsed.hostname.toLowerCase() !== ALLOWED_TMDB_HOST) {
    throw new PortraitProcessingError('DISALLOWED_SOURCE_HOST');
  }
  if (parsed.username || parsed.password || parsed.port) {
    throw new PortraitProcessingError('INVALID_SOURCE_URL');
  }
  if (!parsed.pathname.startsWith('/t/p/')) {
    throw new PortraitProcessingError('DISALLOWED_SOURCE_PATH');
  }
  return parsed;
}

async function readBoundedResponseBody(
  response: Response,
  maxBytes: number,
  signal: AbortSignal
): Promise<Buffer> {
  const contentLengthHeader = response.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new PortraitProcessingError('IMAGE_TOO_LARGE');
    }
  }

  if (!response.body) {
    const ab = await response.arrayBuffer();
    if (ab.byteLength === 0) throw new PortraitProcessingError('EMPTY_SOURCE_IMAGE');
    if (ab.byteLength > maxBytes) throw new PortraitProcessingError('IMAGE_TOO_LARGE');
    return Buffer.from(ab);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      if (signal.aborted) {
        await reader.cancel().catch(() => {});
        throw new PortraitProcessingError('TIMEOUT');
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new PortraitProcessingError('IMAGE_TOO_LARGE');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (total === 0) {
    throw new PortraitProcessingError('EMPTY_SOURCE_IMAGE');
  }
  return Buffer.concat(chunks, total);
}

/**
 * Downloads the trusted TMDB w500 actor profile image with strict SSRF protection,
 * manual redirect host verification, MIME validation, raster signature check, and 5 MB cap.
 */
export async function fetchTrustedTMDBPortrait(
  profilePath: string,
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch
): Promise<Buffer> {
  if (!isValidTMDBProfilePath(profilePath)) {
    throw new PortraitProcessingError('INVALID_PROFILE_PATH');
  }

  const initialUrl = getTMDBImageUrl(profilePath, ACTOR_PORTRAIT_SOURCE_SIZE);
  if (!initialUrl) {
    throw new PortraitProcessingError('INVALID_PROFILE_PATH');
  }

  let currentUrl = assertAllowedTMDBUrl(initialUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let response: Response;
    try {
      response = await fetchImpl(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal,
        headers: {
          Accept: 'image/jpeg,image/png,image/webp;q=0.9,*/*;q=0.1',
        },
      });
    } catch (err) {
      if (signal.aborted) {
        throw new PortraitProcessingError('TIMEOUT');
      }
      throw new PortraitProcessingError(
        'DOWNLOAD_FAILED',
        err instanceof Error ? err.message : 'Download failed'
      );
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location || hop >= MAX_REDIRECTS) {
        throw new PortraitProcessingError('REDIRECT_BLOCKED');
      }
      const nextUrl = new URL(location, currentUrl);
      currentUrl = assertAllowedTMDBUrl(nextUrl.toString());
      continue;
    }

    if (!response.ok) {
      throw new PortraitProcessingError(`DOWNLOAD_HTTP_${response.status}`);
    }

    if (response.url) {
      assertAllowedTMDBUrl(response.url);
    }

    const mime = parseMimeType(response.headers.get('content-type'));
    if (!ALLOWED_SOURCE_MIME_TYPES.has(mime)) {
      throw new PortraitProcessingError('INVALID_MIME');
    }

    const buffer = await readBoundedResponseBody(response, MAX_SOURCE_IMAGE_BYTES, signal);
    if (!hasSupportedRasterSignature(buffer)) {
      throw new PortraitProcessingError('INVALID_RASTER_SIGNATURE');
    }
    return buffer;
  }

  throw new PortraitProcessingError('REDIRECT_BLOCKED');
}

/**
 * EXIF-normalizes, strips metadata, bounds pixels (16 MP), and resizes without enlargement
 * into a lossless RGBA PNG ready for Node AI segmentation.
 */
export async function normalizePortraitInput(
  rawBuffer: Buffer
): Promise<{ pngBuffer: Buffer; width: number; height: number }> {
  const sharpMod = await import('sharp');
  const sharp = sharpMod.default;

  try {
    const pipeline = sharp(rawBuffer, {
      limitInputPixels: MAX_INPUT_PIXELS,
      failOn: 'error',
    })
      .rotate()
      .resize({
        width: TARGET_MAX_DIMENSION_WIDTH,
        height: TARGET_MAX_DIMENSION_HEIGHT,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .ensureAlpha();

    const { data, info } = await pipeline
      .png({ compressionLevel: 1 })
      .toBuffer({ resolveWithObject: true });

    if (!info.width || !info.height || info.width < 32 || info.height < 32) {
      throw new PortraitProcessingError('IMAGE_TOO_SMALL');
    }

    return {
      pngBuffer: data,
      width: info.width,
      height: info.height,
    };
  } catch (err) {
    if (err instanceof PortraitProcessingError) throw err;
    throw new PortraitProcessingError('PREPROCESS_FAILED');
  }
}

// ─── Reusable Cancellable Worker Thread for IMG.LY ONNX Inference ────────────

const SEGMENTATION_WORKER_SOURCE = `
const { parentPort, workerData } = require("node:worker_threads");
const { pathToFileURL } = require("node:url");

let modulePromise = null;

async function loadImglyModule() {
  if (workerData.pkgCjsPath) {
    try {
      return require(workerData.pkgCjsPath);
    } catch (cjsErr) {
      if (!workerData.pkgMjsPath) throw cjsErr;
    }
  }
  return import(pathToFileURL(workerData.pkgMjsPath).href);
}

parentPort.on("message", async (msg) => {
  try {
    if (!modulePromise) {
      modulePromise = loadImglyModule();
    }
    const mod = await modulePromise;
    const removeBackground = mod.removeBackground || mod.default;
    if (typeof removeBackground !== "function") {
      throw new Error("removeBackground export not found");
    }
    const inputBlob = new Blob([msg.input], { type: "image/png" });
    const config = {
      model: msg.model,
      publicPath: msg.publicPath || workerData.defaultPublicPath,
      output: { format: "image/png", quality: 1 },
    };
    const resultBlob = await removeBackground(inputBlob, config);
    const outBytes = new Uint8Array(await resultBlob.arrayBuffer());
    parentPort.postMessage({ id: msg.id, ok: true, output: outBytes }, [outBytes.buffer]);
  } catch (err) {
    parentPort.postMessage({
      id: msg.id,
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
});
`;

let activeWorker: Worker | null = null;
let workerBusy = false;
let nextWorkerMsgId = 1;

// Preserve static dependency tracing for Next.js / Vercel NFT without loading at module init.
export async function loadImglyDirect() {
  return import('@imgly/background-removal-node');
}

function resolveImglyPaths(): {
  pkgCjsPath: string;
  pkgMjsPath: string;
  defaultPublicPath: string;
} {
  const pkgName = ['@imgly', 'background-removal-node'].join('/');
  const candidates: string[] = [];

  try {
    const req = createRequire(path.join(process.cwd(), 'package.json'));
    const resolved = req.resolve(pkgName);
    if (typeof resolved === 'string' && resolved.length > 0) {
      candidates.push(path.dirname(resolved));
    }
  } catch {
    // Fall through to cwd node_modules lookup
  }

  candidates.push(
    path.resolve(process.cwd(), 'node_modules', '@imgly', 'background-removal-node', 'dist')
  );

  let distDir = candidates[0];
  for (const dir of candidates) {
    if (existsSync(path.join(dir, 'resources.json'))) {
      distDir = dir;
      break;
    }
  }

  const pkgCjsPath = path.join(distDir, 'index.cjs');
  const pkgMjsPath = path.join(distDir, 'index.mjs');
  const defaultPublicPath = `${pathToFileURL(distDir).href.replace(/\/$/, '')}/`;
  return {
    pkgCjsPath: existsSync(pkgCjsPath) ? pkgCjsPath : '',
    pkgMjsPath,
    defaultPublicPath,
  };
}

function getOrCreateWorker(): Worker {
  if (activeWorker) return activeWorker;
  const { pkgCjsPath, pkgMjsPath, defaultPublicPath } = resolveImglyPaths();
  const worker = new Worker(SEGMENTATION_WORKER_SOURCE, {
    eval: true,
    workerData: { pkgCjsPath, pkgMjsPath, defaultPublicPath },
  });
  // Allow Node process to exit cleanly without being held open by an idle warm worker
  worker.unref();
  worker.on('exit', () => {
    if (activeWorker === worker) {
      activeWorker = null;
    }
  });
  activeWorker = worker;
  return worker;
}

export async function disposeSegmentationWorker(): Promise<void> {
  const worker = activeWorker;
  activeWorker = null;
  workerBusy = false;
  if (worker) {
    await worker.terminate().catch(() => {});
  }
}

/**
 * Runs `@imgly/background-removal-node` inside a reusable Node `worker_threads` boundary.
 * Reuses the memoized ONNX session across warm jobs, and terminates the worker thread
 * immediately if the AbortSignal fires (avoiding runaway background CPU inference).
 */
export const workerPortraitSegmenter: PortraitSegmenter = async (
  normalizedPngBuffer,
  { model, publicPath, signal }
): Promise<Buffer> => {
  if (signal.aborted) {
    throw new PortraitProcessingError('TIMEOUT');
  }

  // Dedicated ephemeral worker if the shared warm worker is currently busy
  const useShared = !workerBusy;
  let worker: Worker;
  if (useShared) {
    workerBusy = true;
    worker = getOrCreateWorker();
  } else {
    const { pkgCjsPath, pkgMjsPath, defaultPublicPath } = resolveImglyPaths();
    worker = new Worker(SEGMENTATION_WORKER_SOURCE, {
      eval: true,
      workerData: { pkgCjsPath, pkgMjsPath, defaultPublicPath },
    });
    worker.unref();
  }

  const msgId = nextWorkerMsgId++;

  return new Promise<Buffer>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      signal.removeEventListener('abort', onAbort);
      worker.off('message', onMessage);
      worker.off('error', onError);
      worker.off('exit', onExit);
      if (useShared) {
        workerBusy = false;
      } else {
        void worker.terminate().catch(() => {});
      }
    };

    const fail = (err: PortraitProcessingError, killWorker: boolean) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (killWorker) {
        if (activeWorker === worker) activeWorker = null;
        void worker.terminate().catch(() => {});
      }
      reject(err);
    };

    const onAbort = () => {
      fail(new PortraitProcessingError('TIMEOUT'), true);
    };

    const onMessage = (msg: { id?: number; ok?: boolean; output?: Uint8Array; error?: string }) => {
      if (msg.id !== msgId) return;
      if (settled) return;
      settled = true;
      cleanup();
      if (msg.ok && msg.output && msg.output.byteLength > 0) {
        resolve(Buffer.from(msg.output));
      } else {
        reject(new PortraitProcessingError('SEGMENTATION_FAILED', msg.error));
      }
    };

    const onError = (err: Error) => {
      fail(new PortraitProcessingError('SEGMENTATION_FAILED', err.message), true);
    };

    const onExit = (code: number) => {
      if (!settled) {
        fail(new PortraitProcessingError('SEGMENTATION_WORKER_EXITED', `Exit code ${code}`), false);
      }
    };

    signal.addEventListener('abort', onAbort, { once: true });
    worker.on('message', onMessage);
    worker.on('error', onError);
    worker.on('exit', onExit);

    const payloadCopy = new Uint8Array(normalizedPngBuffer);
    worker.postMessage(
      {
        id: msgId,
        input: payloadCopy,
        model,
        publicPath,
      },
      [payloadCopy.buffer]
    );
  });
};

/**
 * Computes actual pixel alpha statistics from raw RGBA pixel data to verify genuine
 * foreground/background separation and reject clipped or empty cutouts.
 */
export function computeAlphaStats(
  rgba: Uint8Array,
  width: number,
  height: number
): PortraitAlphaStats {
  const totalPixels = width * height;
  if (totalPixels === 0 || rgba.length < totalPixels * 4) {
    return {
      transparentRatio: 1,
      opaqueRatio: 0,
      semiTransparentRatio: 0,
      foregroundCenterRatio: 0,
      borderOpaqueRatio: 0,
    };
  }

  let transparent = 0;
  let opaque = 0;
  let semi = 0;

  // Upper-center portrait box (head/face/upper torso framing in 2:3 headshots)
  const cxStart = Math.floor(width * 0.25);
  const cxEnd = Math.ceil(width * 0.75);
  const cyStart = Math.floor(height * 0.12);
  const cyEnd = Math.ceil(height * 0.65);
  let centerTotal = 0;
  let centerForeground = 0;

  // Outer perimeter (top, left, right margins — bottom may legitimately hold shoulders)
  let borderTotal = 0;
  let borderOpaque = 0;

  for (let y = 0; y < height; y += 1) {
    const isTopBorder = y < Math.max(2, Math.floor(height * 0.03));
    const inCenterY = y >= cyStart && y < cyEnd;

    for (let x = 0; x < width; x += 1) {
      const alpha = rgba[(y * width + x) * 4 + 3];

      if (alpha < 16) {
        transparent += 1;
      } else if (alpha > 239) {
        opaque += 1;
      } else {
        semi += 1;
      }

      if (inCenterY && x >= cxStart && x < cxEnd) {
        centerTotal += 1;
        if (alpha >= 128) centerForeground += 1;
      }

      const isSideBorder =
        x < Math.max(2, Math.floor(width * 0.03)) ||
        x >= width - Math.max(2, Math.floor(width * 0.03));
      if (isTopBorder || (isSideBorder && y < Math.floor(height * 0.6))) {
        borderTotal += 1;
        if (alpha > 239) borderOpaque += 1;
      }
    }
  }

  return {
    transparentRatio: transparent / totalPixels,
    opaqueRatio: opaque / totalPixels,
    semiTransparentRatio: semi / totalPixels,
    foregroundCenterRatio: centerTotal > 0 ? centerForeground / centerTotal : 0,
    borderOpaqueRatio: borderTotal > 0 ? borderOpaque / borderTotal : 0,
  };
}

/**
 * Computes a normalized [0..1] foreground bounding box (alpha >= 16, ignoring tiny stray artifacts,
 * with a small safety margin) and selects an adaptive muted backdrop glow preset so dark attire
 * separates cleanly from the dark page without recoloring the subject.
 */
export function computeAlphaBoundsAndGlow(
  rgba: Uint8Array,
  width: number,
  height: number,
  opaqueRatio: number
): { alphaBounds: PortraitAlphaBounds; glowColor: string } {
  const rowCounts = new Uint32Array(height);
  const colCounts = new Uint32Array(width);
  let leftEdgeHits = 0;
  let rightEdgeHits = 0;

  let fgCount = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let darkFgCount = 0;

  const edgeCols = Math.max(1, Math.floor(width * 0.01));

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const a = rgba[idx + 3];
      if (a >= 16) {
        rowCounts[y] += 1;
        colCounts[x] += 1;
      }
      if (a >= 128) {
        if (x < edgeCols) leftEdgeHits += 1;
        if (x >= width - edgeCols) rightEdgeHits += 1;
        // Sample every 2nd pixel for fast wardrobe/luminance preset selection
        if (((x + y) & 1) === 0) {
          const r = rgba[idx];
          const g = rgba[idx + 1];
          const b = rgba[idx + 2];
          sumR += r;
          sumG += g;
          sumB += b;
          fgCount += 1;
          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          if (lum < 68) darkFgCount += 1;
        }
      }
    }
  }

  // Require >= 1.5% of row/column pixels to ignore isolated single-pixel segmentation artifacts
  const minRowPixels = Math.max(2, Math.floor(width * 0.015));
  const minColPixels = Math.max(2, Math.floor(height * 0.015));

  let minY = 0;
  while (minY < height - 1 && rowCounts[minY] < minRowPixels) minY += 1;
  let maxY = height - 1;
  while (maxY > minY && rowCounts[maxY] < minRowPixels) maxY -= 1;

  let minX = 0;
  while (minX < width - 1 && colCounts[minX] < minColPixels) minX += 1;
  let maxX = width - 1;
  while (maxX > minX && colCounts[maxX] < minColPixels) maxX -= 1;

  const margin = 0.02;
  const round3 = (n: number) => Math.round(n * 1000) / 1000;
  const top = round3(Math.max(0, minY / height - margin));
  const bottom = round3(Math.min(1, (maxY + 1) / height + margin));
  const left = round3(Math.max(0, minX / width - margin));
  const right = round3(Math.min(1, (maxX + 1) / width + margin));

  const verticalCoverage = bottom - top;
  const isTightCloseUp =
    verticalCoverage >= 0.9 && top <= 0.05 && bottom >= 0.95 && opaqueRatio >= 0.56;

  const edgeThreshold = Math.max(4, Math.floor(height * edgeCols * 0.14));
  const hasHardSideEdge = leftEdgeHits >= edgeThreshold || rightEdgeHits >= edgeThreshold;

  // Choose a curated, muted dark-mode backdrop glow preset based on subject luminance & warmth
  let glowColor = DEFAULT_ACTOR_HERO_GLOW; // #45586b muted slate/blue-grey
  if (fgCount > 0) {
    const avgR = sumR / fgCount;
    const avgG = sumG / fgCount;
    const avgB = sumB / fgCount;
    const darkRatio = darkFgCount / fgCount;
    const warmth = avgR - avgB;

    if (darkRatio >= 0.52) {
      // Dark suit/jacket dominant: slightly brighter neutral steel-slate for clean separation
      glowColor = '#516376';
    } else if (warmth > 24 && avgG >= avgB) {
      // Warm amber/skin/earth palette: muted slate-stone neutral
      glowColor = '#525866';
    } else if (avgB - avgR > 12) {
      // Cool blue/indigo wardrobe: muted deep slate-blue
      glowColor = '#43556d';
    } else if (avgG > avgR + 6 && avgG > avgB) {
      // Subtle green/teal undertone: muted pewter-slate
      glowColor = '#41595f';
    } else {
      glowColor = DEFAULT_ACTOR_HERO_GLOW;
    }
  }

  return {
    alphaBounds: {
      top,
      left,
      right,
      bottom,
      isTightCloseUp,
      hasHardSideEdge,
    },
    glowColor,
  };
}

/**
 * Encodes segmented RGBA output as transparent WebP (`quality: 85, alphaQuality: 100`),
 * verifies dimensions, WebP container, alpha channel, actual alpha distribution, and size cap.
 */
export async function encodeAndValidateTransparentWebp(
  segmentedBuffer: Buffer,
  expectedWidth: number,
  expectedHeight: number
): Promise<ProcessedPortraitResult> {
  const sharpMod = await import('sharp');
  const sharp = sharpMod.default;

  const base = sharp(segmentedBuffer, {
    limitInputPixels: MAX_INPUT_PIXELS,
    failOn: 'error',
  });

  const meta = await base.metadata();
  if (!meta.width || !meta.height) {
    throw new PortraitProcessingError('MALFORMED_OUTPUT');
  }

  // Keep original rectangular framing without stretching or artificial enlargement
  const needsExactFrame =
    meta.width !== expectedWidth || meta.height !== expectedHeight;
  const framed = needsExactFrame
    ? base.resize({
        width: expectedWidth,
        height: expectedHeight,
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
    : base;

  let webpBuffer = await framed
    .clone()
    .ensureAlpha()
    .webp({ quality: 85, alphaQuality: 100, effort: 4 })
    .toBuffer();

  // Gentle quality step-down when above 200 KB soft target to keep assets compact
  if (webpBuffer.byteLength > TARGET_WEBP_SOFT_BYTES) {
    const compact = await framed
      .clone()
      .ensureAlpha()
      .webp({ quality: 78, alphaQuality: 96, effort: 5 })
      .toBuffer();
    if (compact.byteLength < webpBuffer.byteLength) {
      webpBuffer = compact;
    }
  }

  if (webpBuffer.byteLength === 0 || !isWebpBuffer(webpBuffer)) {
    throw new PortraitProcessingError('MALFORMED_WEBP');
  }
  if (webpBuffer.byteLength > MAX_OUTPUT_WEBP_BYTES) {
    throw new PortraitProcessingError('OUTPUT_TOO_LARGE');
  }

  // Decode the final encoded WebP to validate true post-compression alpha & dimensions
  const decoded = sharp(webpBuffer, { limitInputPixels: MAX_INPUT_PIXELS });
  const webpMeta = await decoded.metadata();
  if (
    webpMeta.format !== 'webp' ||
    webpMeta.width !== expectedWidth ||
    webpMeta.height !== expectedHeight
  ) {
    throw new PortraitProcessingError('WEBP_METADATA_INVALID');
  }
  if (!webpMeta.hasAlpha) {
    throw new PortraitProcessingError('ALPHA_VALIDATION_OPAQUE');
  }

  const { data: rgba, info } = await decoded
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const alphaStats = computeAlphaStats(rgba, info.width, info.height);

  // Reject essentially opaque outputs (background was not actually removed)
  if (alphaStats.transparentRatio < 0.05) {
    throw new PortraitProcessingError('ALPHA_VALIDATION_OPAQUE');
  }
  // Reject fully transparent / implausibly empty cutouts
  if (alphaStats.opaqueRatio < 0.08 || alphaStats.transparentRatio > 0.92) {
    throw new PortraitProcessingError('ALPHA_VALIDATION_EMPTY');
  }
  // Reject severe face/subject clipping in the central portrait region
  if (alphaStats.foregroundCenterRatio < 0.2) {
    throw new PortraitProcessingError('ALPHA_VALIDATION_FACE_CLIPPED');
  }
  // Reject outputs where the entire upper/side border stayed solid opaque
  if (alphaStats.borderOpaqueRatio > 0.96 && alphaStats.transparentRatio < 0.12) {
    throw new PortraitProcessingError('ALPHA_VALIDATION_BORDER_OPAQUE');
  }

  const { alphaBounds, glowColor } = computeAlphaBoundsAndGlow(
    rgba,
    info.width,
    info.height,
    alphaStats.opaqueRatio
  );

  return {
    buffer: webpBuffer,
    width: info.width,
    height: info.height,
    bytes: webpBuffer.byteLength,
    alphaStats,
    alphaBounds,
    glowColor,
  };
}

/**
 * Full server-only image pipeline:
 * 1. SSRF-safe TMDB download
 * 2. EXIF normalization & bounded resize
 * 3. Cancellable Node AI foreground segmentation
 * 4. Transparent WebP encoding & real pixel alpha validation
 */
export async function processActorPortrait(
  options: ProcessPortraitOptions
): Promise<ProcessedPortraitResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const segmenter = options.segmenter ?? workerPortraitSegmenter;

  const sourceBuffer = await fetchTrustedTMDBPortrait(
    options.profilePath,
    options.signal,
    fetchImpl
  );
  if (options.signal.aborted) {
    throw new PortraitProcessingError('TIMEOUT');
  }

  const normalized = await normalizePortraitInput(sourceBuffer);
  if (options.signal.aborted) {
    throw new PortraitProcessingError('TIMEOUT');
  }

  const segmentedBuffer = await segmenter(normalized.pngBuffer, {
    model: options.model,
    publicPath: options.publicPath,
    signal: options.signal,
  });
  if (options.signal.aborted) {
    throw new PortraitProcessingError('TIMEOUT');
  }

  return encodeAndValidateTransparentWebp(
    segmentedBuffer,
    normalized.width,
    normalized.height
  );
}
