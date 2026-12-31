import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {
  buildGithubPortraitPath,
  buildPortraitCacheId,
  buildPortraitDeliveryUrl,
  computePortraitSourceHash,
  isValidPersonId,
  isValidTMDBProfilePath,
  sanitizePortraitErrorCode,
} from '@/lib/actor-portrait/identity';
import {
  buildOriginalActorPortrait,
  isSafePortraitImageUrl,
} from '@/lib/actor-portrait/types';
import {
  MAX_SOURCE_IMAGE_BYTES,
  PortraitProcessingError,
  disposeSegmentationWorker,
  encodeAndValidateTransparentWebp,
  fetchTrustedTMDBPortrait,
  normalizePortraitInput,
  processActorPortrait,
  workerPortraitSegmenter,
} from '@/lib/actor-portrait/process';

async function makeSyntheticPortraitPng(width = 500, height = 750): Promise<Buffer> {
  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${width}" height="${height}" fill="#ffffff"/>
    <ellipse cx="${width / 2}" cy="${Math.round(height * 0.32)}" rx="${Math.round(width * 0.21)}" ry="${Math.round(height * 0.17)}" fill="#d8a27c"/>
    <ellipse cx="${width / 2}" cy="${Math.round(height * 0.19)}" rx="${Math.round(width * 0.22)}" ry="${Math.round(height * 0.085)}" fill="#2c1e16"/>
    <circle cx="${Math.round(width * 0.42)}" cy="${Math.round(height * 0.31)}" r="10" fill="#1a1a1a"/>
    <circle cx="${Math.round(width * 0.58)}" cy="${Math.round(height * 0.31)}" r="10" fill="#1a1a1a"/>
    <path d="M ${Math.round(width * 0.45)} ${Math.round(height * 0.39)} Q ${width / 2} ${Math.round(height * 0.42)} ${Math.round(width * 0.55)} ${Math.round(height * 0.39)}" stroke="#8b3a3a" stroke-width="6" fill="none"/>
    <rect x="${Math.round(width * 0.43)}" y="${Math.round(height * 0.46)}" width="${Math.round(width * 0.14)}" height="${Math.round(height * 0.09)}" fill="#d8a27c"/>
    <path d="M ${Math.round(width * 0.2)} ${height} C ${Math.round(width * 0.2)} ${Math.round(height * 0.59)}, ${Math.round(width * 0.3)} ${Math.round(height * 0.51)}, ${width / 2} ${Math.round(height * 0.51)} C ${Math.round(width * 0.7)} ${Math.round(height * 0.51)}, ${Math.round(width * 0.8)} ${Math.round(height * 0.59)}, ${Math.round(width * 0.8)} ${height} Z" fill="#1e293b"/>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function makeRgbaCutoutPng(
  width: number,
  height: number,
  alphaAt: (x: number, y: number) => number
): Promise<Buffer> {
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      rgba[idx] = 210;
      rgba[idx + 1] = 165;
      rgba[idx + 2] = 135;
      rgba[idx + 3] = alphaAt(x, y);
    }
  }
  return sharp(rgba, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

after(async () => {
  await disposeSegmentationWorker();
});

describe('Actor portrait identity, validation, and URL safety', () => {
  it('validates person IDs and strict single-segment TMDB profile paths', () => {
    assert.equal(isValidPersonId(12345), true);
    assert.equal(isValidPersonId(0), false);
    assert.equal(isValidPersonId(-5), false);
    assert.equal(isValidPersonId(12.5), false);
    assert.equal(isValidPersonId(Number.NaN), false);
    assert.equal(isValidPersonId('12345'), false);

    assert.equal(isValidTMDBProfilePath('/abc123_XYZ-9.jpg'), true);
    assert.equal(isValidTMDBProfilePath('/actor_photo.png'), true);
    assert.equal(isValidTMDBProfilePath('/actor_photo.webp'), true);

    assert.equal(isValidTMDBProfilePath('https://evil.example/a.jpg'), false);
    assert.equal(isValidTMDBProfilePath('//evil.example/a.jpg'), false);
    assert.equal(isValidTMDBProfilePath('/../etc/passwd.jpg'), false);
    assert.equal(isValidTMDBProfilePath('/nested/path.jpg'), false);
    assert.equal(isValidTMDBProfilePath('/img.jpg?redirect=1'), false);
    assert.equal(isValidTMDBProfilePath('/img.jpg#frag'), false);
    assert.equal(isValidTMDBProfilePath('/vector.svg'), false);
    assert.equal(isValidTMDBProfilePath('/%2e%2e/a.jpg'), false);
    assert.equal(isValidTMDBProfilePath(''), false);
    assert.equal(isValidTMDBProfilePath(null), false);
  });

  it('produces deterministic immutable cache keys and GitHub paths that rotate on source or pipeline version changes', () => {
    const hashA = computePortraitSourceHash('/actorA.jpg', 'w500');
    const hashA2 = computePortraitSourceHash('/actorA.jpg', 'w500');
    const hashB = computePortraitSourceHash('/actorB.jpg', 'w500');

    assert.equal(hashA.length, 32);
    assert.equal(hashA, hashA2);
    assert.notEqual(hashA, hashB);

    const keyV1 = buildPortraitCacheId(500, 'v1', hashA);
    const keyV2 = buildPortraitCacheId(500, 'v2', hashA);
    const keyNewSource = buildPortraitCacheId(500, 'v1', hashB);

    assert.equal(keyV1, `500:v1:${hashA}`);
    assert.notEqual(keyV1, keyV2);
    assert.notEqual(keyV1, keyNewSource);

    const pathV1 = buildGithubPortraitPath(500, 'v1', hashA);
    const pathV2 = buildGithubPortraitPath(500, 'v2', hashA);
    assert.equal(pathV1, `actors/500/v1-${hashA}.webp`);
    assert.notEqual(pathV1, pathV2);

    const commitSha = 'a'.repeat(40);
    const rawUrl = buildPortraitDeliveryUrl({
      owner: 'rohitkumar91131',
      repo: 'freeplix-actor-images',
      commitSha,
      githubPath: pathV1,
      delivery: 'raw',
    });
    const jsdUrl = buildPortraitDeliveryUrl({
      owner: 'rohitkumar91131',
      repo: 'freeplix-actor-images',
      commitSha,
      githubPath: pathV1,
      delivery: 'jsdelivr',
    });

    assert.equal(
      rawUrl,
      `https://raw.githubusercontent.com/rohitkumar91131/freeplix-actor-images/${commitSha}/${pathV1}`
    );
    assert.equal(
      jsdUrl,
      `https://cdn.jsdelivr.net/gh/rohitkumar91131/freeplix-actor-images@${commitSha}/${pathV1}`
    );
    assert.equal(isSafePortraitImageUrl(rawUrl), true);
    assert.equal(isSafePortraitImageUrl(jsdUrl), true);

    assert.equal(isSafePortraitImageUrl('data:image/webp;base64,AAAA'), false);
    assert.equal(isSafePortraitImageUrl('http://raw.githubusercontent.com/a/b/c'), false);
    assert.equal(isSafePortraitImageUrl('https://evil.example/a.webp'), false);
    assert.equal(isSafePortraitImageUrl('javascript:alert(1)'), false);

    assert.equal(buildOriginalActorPortrait('/actorA.jpg').mode, 'original');
    assert.equal(buildOriginalActorPortrait(null).imageUrl, null);
    assert.equal(sanitizePortraitErrorCode('token=ghp_secret! bad/err'), 'TOKEN_GHP_SECRET_BAD_ERR');
  });
});

describe('SSRF-safe download and transparent WebP alpha validation', () => {
  it('blocks malicious paths, off-origin redirects, SVG/non-raster MIME, disguised payloads, and oversized bodies', async () => {
    const signal = new AbortController().signal;

    // 1. Malicious path
    await assert.rejects(
      () => fetchTrustedTMDBPortrait('https://169.254.169.254/latest.jpg', signal),
      (err: unknown) => err instanceof PortraitProcessingError && err.code === 'INVALID_PROFILE_PATH'
    );

    // 2. Off-origin redirect blocked
    const redirectFetch: typeof fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { location: 'https://evil.example/actor.jpg' },
      });
    await assert.rejects(
      () => fetchTrustedTMDBPortrait('/valid.jpg', signal, redirectFetch),
      (err: unknown) => err instanceof PortraitProcessingError && err.code === 'DISALLOWED_SOURCE_HOST'
    );

    // 3. SVG MIME rejected
    const svgFetch: typeof fetch = async () =>
      new Response('<svg></svg>', {
        status: 200,
        headers: { 'content-type': 'image/svg+xml' },
      });
    await assert.rejects(
      () => fetchTrustedTMDBPortrait('/valid.jpg', signal, svgFetch),
      (err: unknown) => err instanceof PortraitProcessingError && err.code === 'INVALID_MIME'
    );

    // 4. Disguised non-raster bytes with image/jpeg header rejected
    const fakeJpgFetch: typeof fetch = async () =>
      new Response('<html>not an image</html>', {
        status: 200,
        headers: { 'content-type': 'image/jpeg' },
      });
    await assert.rejects(
      () => fetchTrustedTMDBPortrait('/valid.jpg', signal, fakeJpgFetch),
      (err: unknown) =>
        err instanceof PortraitProcessingError && err.code === 'INVALID_RASTER_SIGNATURE'
    );

    // 5. Oversized payload rejected (>5 MiB)
    const oversizedFetch: typeof fetch = async () =>
      new Response(new Uint8Array(MAX_SOURCE_IMAGE_BYTES + 1024), {
        status: 200,
        headers: {
          'content-type': 'image/jpeg',
          'content-length': String(MAX_SOURCE_IMAGE_BYTES + 1024),
        },
      });
    await assert.rejects(
      () => fetchTrustedTMDBPortrait('/valid.jpg', signal, oversizedFetch),
      (err: unknown) => err instanceof PortraitProcessingError && err.code === 'IMAGE_TOO_LARGE'
    );
  });

  it('validates genuine alpha separation and rejects opaque, empty, or face-clipped outputs', async () => {
    // Healthy cutout: central person silhouette opaque, surrounding background transparent
    const goodCutout = await makeRgbaCutoutPng(200, 300, (x, y) => {
      const inHead = (x - 100) ** 2 / 42 ** 2 + (y - 95) ** 2 / 55 ** 2 <= 1;
      const inTorso = x >= 45 && x <= 155 && y >= 150;
      return inHead || inTorso ? 255 : 0;
    });

    const result = await encodeAndValidateTransparentWebp(goodCutout, 200, 300);
    assert.equal(result.width, 200);
    assert.equal(result.height, 300);
    assert.ok(result.bytes > 0 && result.bytes < 200_000);
    assert.ok(result.alphaStats.transparentRatio > 0.3);
    assert.ok(result.alphaStats.opaqueRatio > 0.25);
    assert.ok(result.alphaStats.foregroundCenterRatio > 0.5);
    assert.ok(result.alphaBounds && result.alphaBounds.top > 0.05 && result.alphaBounds.bottom <= 1);
    assert.equal(result.alphaBounds?.hasHardSideEdge, false);
    assert.equal(result.alphaBounds?.isTightCloseUp, false);
    assert.match(result.glowColor ?? '', /^#[0-9a-f]{6}$/i);

    // Wide-shoulder portrait touching side borders detects hasHardSideEdge=true
    const hardEdgeCutout = await makeRgbaCutoutPng(200, 300, (x, y) => {
      const inHead = (x - 100) ** 2 / 40 ** 2 + (y - 90) ** 2 / 50 ** 2 <= 1;
      const inWideShoulders = y >= 150; // touches left (x=0) and right (x=199) borders
      return inHead || inWideShoulders ? 255 : 0;
    });
    const hardEdgeRes = await encodeAndValidateTransparentWebp(hardEdgeCutout, 200, 300);
    assert.equal(hardEdgeRes.alphaBounds?.hasHardSideEdge, true);

    const decodedMeta = await sharp(result.buffer).metadata();
    assert.equal(decodedMeta.format, 'webp');
    assert.equal(decodedMeta.hasAlpha, true);

    // Fully opaque output rejected
    const opaquePng = await makeRgbaCutoutPng(200, 300, () => 255);
    await assert.rejects(
      () => encodeAndValidateTransparentWebp(opaquePng, 200, 300),
      (err: unknown) =>
        err instanceof PortraitProcessingError && err.code === 'ALPHA_VALIDATION_OPAQUE'
    );

    // Fully transparent output rejected
    const emptyPng = await makeRgbaCutoutPng(200, 300, () => 0);
    await assert.rejects(
      () => encodeAndValidateTransparentWebp(emptyPng, 200, 300),
      (err: unknown) =>
        err instanceof PortraitProcessingError && err.code === 'ALPHA_VALIDATION_EMPTY'
    );

    // Face-clipped output (only bottom corner opaque, upper center erased) rejected
    const faceClippedPng = await makeRgbaCutoutPng(200, 300, (_x, y) => (y >= 220 ? 255 : 0));
    await assert.rejects(
      () => encodeAndValidateTransparentWebp(faceClippedPng, 200, 300),
      (err: unknown) =>
        err instanceof PortraitProcessingError && err.code === 'ALPHA_VALIDATION_FACE_CLIPPED'
    );
  });

  it('normalizes input without artificial enlargement and runs real IMG.LY worker segmentation into transparent WebP', async () => {
    const fixturePng = await makeSyntheticPortraitPng(320, 480);
    const normalized = await normalizePortraitInput(fixturePng);
    assert.equal(normalized.width, 320);
    assert.equal(normalized.height, 480);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    try {
      const processed = await processActorPortrait({
        profilePath: '/synthetic_actor.png',
        model: 'small',
        signal: controller.signal,
        fetchImpl: async () =>
          new Response(new Uint8Array(fixturePng), {
            status: 200,
            headers: {
              'content-type': 'image/png',
              'content-length': String(fixturePng.byteLength),
            },
          }),
        segmenter: workerPortraitSegmenter,
      });

      assert.equal(processed.width, 320);
      assert.equal(processed.height, 480);
      assert.ok(processed.bytes > 0 && processed.bytes < 200_000);
      assert.ok(processed.alphaStats.transparentRatio >= 0.25);
      assert.ok(processed.alphaStats.opaqueRatio >= 0.2);
      assert.ok(processed.alphaStats.foregroundCenterRatio >= 0.4);
    } finally {
      clearTimeout(timer);
    }
  });
});
