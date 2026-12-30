import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {
  contrast,
  deriveMovieTheme,
  deriveMovieThemeFromPalettes,
  hexToOklch,
  mixHexSrgb,
  type ExtractedPalette,
} from '@/lib/movie-theme/colors';
import {
  MOVIE_THEME_SCHEMA_VERSION,
  isHex,
  parseMovieTheme,
  themeStyle,
  type MovieTheme,
} from '@/lib/movie-theme/types';
import { extractVibrantPaletteFromBuffer } from '@/lib/movie-theme/server';

/**
 * Generates a deterministic, valid RGB PNG buffer in memory for local fixture testing
 * without relying on copyrighted artwork or network calls.
 */
function makeSyntheticPng(
  width: number,
  height: number,
  pixelFn: (x: number, y: number) => [number, number, number]
): Buffer {
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[i] = c >>> 0;
  }
  const crc32 = (buf: Buffer): number => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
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
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB

  const rows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3);
    row[0] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixelFn(x, y);
      row[1 + x * 3] = Math.max(0, Math.min(255, Math.round(r)));
      row[2 + x * 3] = Math.max(0, Math.min(255, Math.round(g)));
      row[3 + x * 3] = Math.max(0, Math.min(255, Math.round(b)));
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

function assertAccessibleTheme(theme: MovieTheme, label: string): void {
  const validated = parseMovieTheme(theme);
  assert.ok(validated, `${label}: parseMovieTheme should accept generated theme`);

  // OKLCH dark surface hierarchy checks (Section 6)
  const bgL = hexToOklch(theme.background).L;
  const surfL = hexToOklch(theme.surface).L;
  const raisedL = hexToOklch(theme.surfaceRaised).L;

  assert.ok(bgL >= 0.13 && bgL <= 0.22, `${label}: background OKLCH L=${bgL.toFixed(3)} out of [0.13, 0.22]`);
  assert.ok(surfL >= 0.19 && surfL <= 0.28, `${label}: surface OKLCH L=${surfL.toFixed(3)} out of [0.19, 0.28]`);
  assert.ok(raisedL >= 0.25 && raisedL <= 0.34, `${label}: raised OKLCH L=${raisedL.toFixed(3)} out of [0.25, 0.34]`);
  assert.ok(bgL < surfL && surfL < raisedL, `${label}: surface hierarchy must step upward`);

  // Text readability >= 4.5:1 across all surfaces
  for (const surface of [theme.background, theme.surface, theme.surfaceRaised]) {
    assert.ok(
      contrast(theme.foreground, surface) >= 4.5,
      `${label}: foreground contrast vs ${surface} = ${contrast(theme.foreground, surface).toFixed(2)}`
    );
    assert.ok(
      contrast(theme.mutedForeground, surface) >= 4.5,
      `${label}: mutedForeground contrast vs ${surface} = ${contrast(theme.mutedForeground, surface).toFixed(2)}`
    );
    assert.ok(
      contrast(theme.link, surface) >= 4.5,
      `${label}: link contrast vs ${surface} = ${contrast(theme.link, surface).toFixed(2)}`
    );
  }

  // Primary CTA endpoints, hover, and gradient midpoints >= 4.5:1 against shared onAccent
  assert.ok(contrast(theme.accent, theme.onAccent) >= 4.5, `${label}: accent vs onAccent < 4.5`);
  assert.ok(contrast(theme.accentHover, theme.onAccent) >= 4.5, `${label}: accentHover vs onAccent < 4.5`);
  assert.ok(contrast(theme.accentEnd, theme.onAccent) >= 4.5, `${label}: accentEnd vs onAccent < 4.5`);

  for (const stop of [0.25, 0.5, 0.75]) {
    const mid = mixHexSrgb(theme.accent, theme.accentEnd, stop);
    assert.ok(
      contrast(mid, theme.onAccent) >= 4.5,
      `${label}: CTA gradient stop ${stop} (${mid}) vs ${theme.onAccent} = ${contrast(mid, theme.onAccent).toFixed(2)}`
    );
  }

  // UI component visibility & focus ring >= 3:1
  assert.ok(contrast(theme.accent, theme.background) >= 3.0, `${label}: accent vs background < 3.0`);
  assert.ok(contrast(theme.accent, theme.surface) >= 3.0, `${label}: accent vs surface < 3.0`);
  assert.ok(contrast(theme.ring, theme.surface) >= 3.0, `${label}: ring vs surface < 3.0`);
}

describe('MovieTheme types & parser', () => {
  it('validates hex strings and rejects untrusted CSS expressions', () => {
    assert.equal(isHex('#1a2b3c'), true);
    assert.equal(isHex('#ABCDEF'), true);
    assert.equal(isHex('#fff'), false);
    assert.equal(isHex('rgb(0,0,0)'), false);
    assert.equal(isHex('#112233; background: url(evil)'), false);

    assert.equal(parseMovieTheme(null), null);
    assert.equal(parseMovieTheme({ schemaVersion: 2 }), null);
    assert.equal(
      parseMovieTheme({
        schemaVersion: MOVIE_THEME_SCHEMA_VERSION,
        background: '#111111',
        surface: 'expression(alert(1))',
      }),
      null
    );
  });

  it('maps null theme to empty style and valid theme to all semantic CSS custom properties', () => {
    assert.deepEqual(themeStyle(null), {});

    const sample = deriveMovieTheme({
      DarkMuted: { hex: '#3a2414', population: 400 },
      Vibrant: { hex: '#d98c36', population: 250 },
    });
    assert.ok(sample);
    const style = themeStyle(sample) as Record<string, string>;
    assert.equal(style['--background'], sample.background);
    assert.equal(style['--primary'], sample.accent);
    assert.equal(style['--primary-foreground'], sample.onAccent);
    assert.equal(style['--movie-accent-hover'], sample.accentHover);
    assert.equal(style['--movie-accent-end'], sample.accentEnd);
    assert.equal(style['--movie-link'], sample.link);
    assert.equal(style['--movie-hero-shade'], sample.heroShade);
    for (const val of Object.values(style)) {
      assert.equal(isHex(val), true);
    }
  });
});

describe('Cinematic artwork fixture extraction & color derivation', () => {
  it('extracts deterministic, distinct, accessible themes across 5 cinematic archetypes', async () => {
    const fixtures: Array<{ name: string; buffer: Buffer }> = [
      {
        name: 'dune-warm-sand',
        buffer: makeSyntheticPng(48, 28, (x, y) => [
          120 + (x / 48) * 115,
          70 + (y / 28) * 80,
          28 + (x / 48) * 28,
        ]),
      },
      {
        name: 'batman-dark-crimson',
        buffer: makeSyntheticPng(48, 28, (x, y) => [
          x > 20 ? 155 + ((x - 20) / 28) * 65 : 28 + y,
          12 + (y / 28) * 18,
          14 + (y / 28) * 16,
        ]),
      },
      {
        name: 'interstellar-cool-slate',
        buffer: makeSyntheticPng(48, 28, (x, y) => [
          18 + (x / 48) * 45,
          44 + (y / 28) * 80,
          76 + (x / 48) * 135,
        ]),
      },
      {
        name: 'archival-grayscale',
        buffer: makeSyntheticPng(48, 28, (x, y) => {
          const g = 24 + ((x + y) / 76) * 200;
          return [g, g, g];
        }),
      },
      {
        name: 'pastel-animation',
        buffer: makeSyntheticPng(48, 28, (x, y) => [
          215 + (x / 48) * 30,
          175 + (y / 28) * 50,
          195 + ((x + y) / 76) * 45,
        ]),
      },
    ];

    const derivedByName = new Map<string, MovieTheme>();

    for (const fixture of fixtures) {
      const palette1 = await extractVibrantPaletteFromBuffer(fixture.buffer);
      const palette2 = await extractVibrantPaletteFromBuffer(fixture.buffer);
      assert.ok(palette1, `${fixture.name}: Vibrant should return swatches`);

      const theme1 = deriveMovieTheme(palette1);
      const theme2 = deriveMovieTheme(palette2!);
      assert.ok(theme1, `${fixture.name}: deriveMovieTheme should succeed`);
      assert.deepEqual(theme1, theme2, `${fixture.name}: theme derivation must be deterministic`);

      assertAccessibleTheme(theme1, fixture.name);
      derivedByName.set(fixture.name, theme1);
    }

    // Warm vs cool vs crimson themes must be visually distinct
    assert.notEqual(
      derivedByName.get('dune-warm-sand')!.accent,
      derivedByName.get('interstellar-cool-slate')!.accent
    );
    assert.notEqual(
      derivedByName.get('batman-dark-crimson')!.background,
      derivedByName.get('interstellar-cool-slate')!.background
    );

    // Grayscale archival film must stay restrained/neutral (no invented saturated neon!)
    const mono = derivedByName.get('archival-grayscale')!;
    assert.ok(
      hexToOklch(mono.background).C < 0.015,
      `grayscale background chroma too high: ${hexToOklch(mono.background).C}`
    );
    assert.ok(
      hexToOklch(mono.accent).C < 0.02,
      `grayscale accent chroma too high: ${hexToOklch(mono.accent).C}`
    );
  });

  it('handles extreme edge-case palettes (bright neon, pure black, pure white, sparse swatches)', () => {
    const edgeCases: Array<{ name: string; palette: ExtractedPalette }> = [
      {
        name: 'neon-yellow',
        palette: {
          Vibrant: { hex: '#ffff00', population: 900 },
          DarkMuted: { hex: '#333300', population: 100 },
        },
      },
      {
        name: 'pure-white-only',
        palette: {
          LightMuted: { hex: '#ffffff', population: 500 },
        },
      },
      {
        name: 'pure-black-only',
        palette: {
          DarkMuted: { hex: '#000000', population: 500 },
        },
      },
      {
        name: 'deep-indigo-dark-accent',
        palette: {
          DarkVibrant: { hex: '#140f4b', population: 800 },
        },
      },
      {
        name: 'pastel-cyan',
        palette: {
          LightVibrant: { hex: '#a8f0ff', population: 600 },
          Muted: { hex: '#6d94a0', population: 300 },
        },
      },
    ];

    for (const tc of edgeCases) {
      const theme = deriveMovieTheme(tc.palette);
      assert.ok(theme, `${tc.name}: should derive valid theme`);
      assertAccessibleTheme(theme, tc.name);
    }

    // Empty palette cleanly returns null
    assert.equal(deriveMovieTheme({}), null);
  });

  it('clusters nearby hues in multi-image enrichment instead of averaging opposing hues into gray', () => {
    const heroWarm: ExtractedPalette = {
      DarkMuted: { hex: '#3e2212', population: 500 },
      Vibrant: { hex: '#d97724', population: 600 },
    };
    const extraCyan: ExtractedPalette = {
      DarkMuted: { hex: '#0e3542', population: 400 },
      Vibrant: { hex: '#1ab2d6', population: 500 },
    };

    const merged = deriveMovieThemeFromPalettes([
      { palette: heroWarm, weight: 0.7 },
      { palette: extraCyan, weight: 0.15 },
      { palette: extraCyan, weight: 0.15 },
    ]);
    assert.ok(merged);
    assertAccessibleTheme(merged, 'multi-image-weighted');

    // Accent should remain in the warm orange/amber family (hue ~25..85), not muddy gray
    const accentOklch = hexToOklch(merged.accent);
    assert.ok(accentOklch.C >= 0.08, `expected vibrant warm accent chroma, got ${accentOklch.C}`);
    assert.ok(
      accentOklch.h >= 20 && accentOklch.h <= 95,
      `expected warm hero hue, got ${accentOklch.h}`
    );
  });
});
