import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {
  buildMovieThemeCacheKey,
  clearLocalMovieThemeCache,
  getMovieTheme,
  isValidTMDBImagePath,
  selectArtworkPaths,
} from '@/lib/movie-theme/server';
import type { MovieThemeCacheDocument, PersistentThemeStore } from '@/lib/movie-theme/cache';
import { parseMovieTheme, type MovieTheme } from '@/lib/movie-theme/types';

function makeSolidPng(r: number, g: number, b: number): Buffer {
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[i] = c >>> 0;
  }
  const crc32 = (buf: Buffer): number => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer): Buffer => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(24, 0);
  ihdr.writeUInt32BE(16, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const rows: Buffer[] = [];
  for (let y = 0; y < 16; y++) {
    const row = Buffer.alloc(1 + 24 * 3);
    row[0] = 0;
    for (let x = 0; x < 24; x++) {
      row[1 + x * 3] = Math.min(255, r + x);
      row[2 + x * 3] = Math.min(255, g + y);
      row[3 + x * 3] = b;
    }
    rows.push(row);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function makeImageResponse(buffer: Buffer, contentType = 'image/png', extraHeaders: Record<string, string> = {}): Response {
  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'content-type': contentType,
      'content-length': String(buffer.byteLength),
      ...extraHeaders,
    },
  });
}

describe('TMDB artwork path validation & selection', () => {
  it('accepts valid TMDB paths and rejects URLs, traversal, extra segments, and bad extensions', () => {
    assert.equal(isValidTMDBImagePath('/abc123_XYZ-9.jpg'), true);
    assert.equal(isValidTMDBImagePath('/backdrop.png'), true);
    assert.equal(isValidTMDBImagePath('/scene_01.webp'), true);

    assert.equal(isValidTMDBImagePath('https://evil.com/img.jpg'), false);
    assert.equal(isValidTMDBImagePath('//evil.com/img.jpg'), false);
    assert.equal(isValidTMDBImagePath('/../secret.jpg'), false);
    assert.equal(isValidTMDBImagePath('/nested/path.jpg'), false);
    assert.equal(isValidTMDBImagePath('/img.jpg?redirect=1'), false);
    assert.equal(isValidTMDBImagePath('/logo.svg'), false);
    assert.equal(isValidTMDBImagePath(''), false);
    assert.equal(isValidTMDBImagePath(null), false);
  });

  it('selects backdrop_path first, then text-free landscape backdrops, then poster_path, ignoring logos', () => {
    const paths = selectArtworkPaths(
      {
        backdrop_path: '/hero_backdrop.jpg',
        poster_path: '/poster_01.jpg',
        images: {
          backdrops: [
            { file_path: '/english_text.jpg', width: 1920, height: 1080, aspect_ratio: 1.77, iso_639_1: 'en', vote_average: 9, vote_count: 50 },
            { file_path: '/clean_scene_1.jpg', width: 1920, height: 1080, aspect_ratio: 1.77, iso_639_1: null, vote_average: 0, vote_count: 0 },
            { file_path: '/clean_scene_2.jpg', width: 1920, height: 1080, aspect_ratio: 1.77, iso_639_1: null, vote_average: 7.5, vote_count: 10 },
            { file_path: '/portrait_bad.jpg', width: 500, height: 750, aspect_ratio: 0.67, iso_639_1: null },
          ],
          posters: [{ file_path: '/poster_02.jpg', width: 500, height: 750, aspect_ratio: 0.67 }],
          logos: [{ file_path: '/logo_01.png', width: 500, height: 200, aspect_ratio: 2.5 }],
        },
      },
      3
    );

    assert.deepEqual(paths, ['/hero_backdrop.jpg', '/clean_scene_2.jpg', '/clean_scene_1.jpg']);

    // Falls back to poster_path when no backdrops exist
    const posterFallback = selectArtworkPaths({
      backdrop_path: null,
      poster_path: '/poster_only.jpg',
      images: { backdrops: [], posters: [], logos: [{ file_path: '/logo_only.png', width: 500, height: 200, aspect_ratio: 2.5 }] },
    });
    assert.deepEqual(posterFallback, ['/poster_only.jpg']);
  });

  it('generates separate cache keys for movie vs TV with the same ID and invalidates on path/version change', () => {
    const movieKey = buildMovieThemeCacheKey('movie', 12345, ['/a.jpg'], 1);
    const tvKey = buildMovieThemeCacheKey('tv', 12345, ['/a.jpg'], 1);
    const changedPathKey = buildMovieThemeCacheKey('movie', 12345, ['/b.jpg'], 1);
    const changedAlgoKey = buildMovieThemeCacheKey('movie', 12345, ['/a.jpg'], 2);

    assert.notEqual(movieKey, tvKey);
    assert.notEqual(movieKey, changedPathKey);
    assert.notEqual(movieKey, changedAlgoKey);
  });
});

describe('Server extraction, caching, dedupe, and fallback behavior', () => {
  beforeEach(() => {
    clearLocalMovieThemeCache();
  });

  it('caches warm hits in memory with zero repeated downloads or quantizations', async () => {
    const png = makeSolidPng(165, 92, 34);
    let fetchCount = 0;
    let extractCalls = 0;

    const fakeFetch: typeof fetch = async () => {
      fetchCount += 1;
      return makeImageResponse(png);
    };

    const item = { backdrop_path: '/warm_cache.jpg', poster_path: null };

    const first = await getMovieTheme({
      type: 'movie',
      id: 693134,
      item,
      store: null,
      fetchImpl: fakeFetch,
      disableLogging: true,
    });
    assert.ok(parseMovieTheme(first));
    assert.equal(fetchCount, 1);

    const second = await getMovieTheme({
      type: 'movie',
      id: 693134,
      item,
      store: null,
      fetchImpl: fakeFetch,
      extractPaletteImpl: async () => {
        extractCalls += 1;
        return null;
      },
      disableLogging: true,
    });

    assert.deepEqual(second, first);
    assert.equal(fetchCount, 1, 'warm hit must not re-download artwork');
    assert.equal(extractCalls, 0, 'warm hit must not re-quantize');
  });

  it('deduplicates concurrent in-flight cold requests', async () => {
    const png = makeSolidPng(42, 88, 155);
    let fetchCount = 0;

    const fakeFetch: typeof fetch = async () => {
      fetchCount += 1;
      await new Promise((r) => setTimeout(r, 25));
      return makeImageResponse(png);
    };

    const item = { backdrop_path: '/inflight_test.jpg', poster_path: null };
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        getMovieTheme({
          type: 'tv',
          id: 94997,
          item,
          store: null,
          fetchImpl: fakeFetch,
          disableLogging: true,
        })
      )
    );

    assert.equal(fetchCount, 1);
    for (const r of results) {
      assert.deepEqual(r, results[0]);
      assert.ok(parseMovieTheme(r));
    }
  });

  it('reads from persistent store without fetching, and degrades gracefully on DB outage', async () => {
    const dbMap = new Map<string, MovieThemeCacheDocument>();
    const memoryStore: PersistentThemeStore = {
      async get(key) {
        return dbMap.get(key)?.theme ?? null;
      },
      async set(doc) {
        dbMap.set(doc._id, doc);
      },
    };

    const png = makeSolidPng(150, 35, 42);
    let fetchCount = 0;
    const fakeFetch: typeof fetch = async () => {
      fetchCount += 1;
      return makeImageResponse(png);
    };

    const item = { backdrop_path: '/db_cached.jpg', poster_path: null };
    const generated = await getMovieTheme({
      type: 'movie',
      id: 414906,
      item,
      store: memoryStore,
      fetchImpl: fakeFetch,
      disableLogging: true,
    });
    assert.ok(generated);
    assert.equal(fetchCount, 1);
    assert.equal(dbMap.size, 1);

    // Simulate cold process restart (clear local Map) -> should hit persistent store with 0 fetches
    clearLocalMovieThemeCache();
    const fromDb = await getMovieTheme({
      type: 'movie',
      id: 414906,
      item,
      store: memoryStore,
      fetchImpl: fakeFetch,
      disableLogging: true,
    });
    assert.deepEqual(fromDb, generated);
    assert.equal(fetchCount, 1, 'persistent store hit must not re-fetch image');

    // Simulate DB outage -> must not throw and should still derive palette cleanly
    clearLocalMovieThemeCache();
    const brokenStore: PersistentThemeStore = {
      async get() {
        throw new Error('MongoNetworkError: connection refused');
      },
      async set() {
        throw new Error('MongoNetworkError: write failed');
      },
    };
    const duringOutage = await getMovieTheme({
      type: 'movie',
      id: 414906,
      item,
      store: brokenStore,
      fetchImpl: fakeFetch,
      disableLogging: true,
    });
    assert.deepEqual(duringOutage, generated);
  });

  it('falls back to null on missing artwork, malformed paths, bad MIME, oversized body, timeout, and decode error', async () => {
    // 1. Missing artwork
    assert.equal(
      await getMovieTheme({
        type: 'movie',
        id: 10,
        item: { backdrop_path: null, poster_path: null },
        store: null,
        disableLogging: true,
      }),
      null
    );

    // 2. Malformed path
    assert.equal(
      await getMovieTheme({
        type: 'movie',
        id: 11,
        item: { backdrop_path: 'https://evil.example/x.jpg', poster_path: '/../../etc/passwd.jpg' },
        store: null,
        disableLogging: true,
      }),
      null
    );

    // 3. Unsupported MIME type (HTML/SVG)
    let persistedCount = 0;
    const trackingStore: PersistentThemeStore = {
      async get() { return null; },
      async set() { persistedCount += 1; },
    };

    assert.equal(
      await getMovieTheme({
        type: 'movie',
        id: 12,
        item: { backdrop_path: '/bad_mime.jpg', poster_path: null },
        store: trackingStore,
        fetchImpl: async () => new Response('<html>oops</html>', { status: 200, headers: { 'content-type': 'text/html' } }),
        disableLogging: true,
      }),
      null
    );

    // 4. Oversized content-length (> 2 MiB)
    assert.equal(
      await getMovieTheme({
        type: 'movie',
        id: 13,
        item: { backdrop_path: '/huge_file.jpg', poster_path: null },
        store: trackingStore,
        fetchImpl: async () =>
          new Response(new Uint8Array(10), {
            status: 200,
            headers: { 'content-type': 'image/jpeg', 'content-length': String(5 * 1024 * 1024) },
          }),
        disableLogging: true,
      }),
      null
    );

    // 5. Decode error (corrupted bytes)
    assert.equal(
      await getMovieTheme({
        type: 'movie',
        id: 14,
        item: { backdrop_path: '/corrupt.jpg', poster_path: null },
        store: trackingStore,
        fetchImpl: async () => makeImageResponse(Buffer.from('not-a-valid-image-buffer'), 'image/jpeg'),
        disableLogging: true,
      }),
      null
    );

    // 6. Timeout / slow upstream exceeding budget
    assert.equal(
      await getMovieTheme({
        type: 'movie',
        id: 15,
        item: { backdrop_path: '/slow.jpg', poster_path: null },
        store: trackingStore,
        budgetMs: 120,
        fetchImpl: async (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              const err = new Error('Aborted');
              err.name = 'AbortError';
              reject(err);
            });
          }),
        disableLogging: true,
      }),
      null
    );

    // Failures must NEVER be persisted to the shared DB as valid themes
    assert.equal(persistedCount, 0);
  });

  it('requests JPEG/PNG instead of WebP from TMDB CDN and decodes WebP payloads via fallback', async () => {
    const png = makeSolidPng(180, 95, 42);
    let capturedAccept = '';

    const theme = await getMovieTheme({
      type: 'movie',
      id: 438631,
      item: { backdrop_path: '/accept_header_check.jpg', poster_path: null },
      store: null,
      fetchImpl: async (_url, init) => {
        const headers = new Headers(init?.headers);
        capturedAccept = headers.get('accept') || '';
        return makeImageResponse(png, 'image/jpeg');
      },
      disableLogging: true,
    });

    assert.ok(parseMovieTheme(theme));
    assert.equal(capturedAccept, 'image/jpeg,image/png');
    assert.equal(capturedAccept.includes('webp'), false);

    // Also verify true WebP payload decodes cleanly when sharp is available
    const sharpMod = await import('sharp');
    const sharpFn = sharpMod.default ?? sharpMod;
    const webpBuffer = await sharpFn(png).webp().toBuffer();

    const webpTheme = await getMovieTheme({
      type: 'movie',
      id: 438632,
      item: { backdrop_path: '/webp_payload_check.webp', poster_path: null },
      store: null,
      fetchImpl: async () => makeImageResponse(webpBuffer, 'image/webp'),
      disableLogging: true,
    });
    assert.ok(parseMovieTheme(webpTheme));
  });
});
