import { MOVIE_THEME_SCHEMA_VERSION, isHex, type Hex, type MovieTheme } from './types';

export interface ExtractedSwatch {
  hex: Hex;
  population: number;
}

export interface ExtractedPalette {
  Vibrant?: ExtractedSwatch | null;
  DarkVibrant?: ExtractedSwatch | null;
  LightVibrant?: ExtractedSwatch | null;
  Muted?: ExtractedSwatch | null;
  DarkMuted?: ExtractedSwatch | null;
  LightMuted?: ExtractedSwatch | null;
}

export interface WeightedPaletteInput {
  palette: ExtractedPalette;
  weight: number;
}

export interface OklchColor {
  L: number;
  C: number;
  h: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function normalizeHue(h: number): number {
  const mod = h % 360;
  return mod < 0 ? mod + 360 : mod;
}

function hueDistance(a: number, b: number): number {
  const d = Math.abs(normalizeHue(a) - normalizeHue(b));
  return d > 180 ? 360 - d : d;
}

function linearChannel(v: number): number {
  const x = v / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}

function srgbChannel(linear: number): number {
  const clamped = clamp(linear, 0, 1);
  const srgb =
    clamped <= 0.0031308
      ? 12.92 * clamped
      : 1.055 * clamped ** (1 / 2.4) - 0.055;
  return Math.round(clamp(srgb, 0, 1) * 255);
}

export function hexToRgb(hex: string): [number, number, number] {
  if (!isHex(hex)) throw new Error(`Invalid hex color: ${hex}`);
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): Hex {
  const toByte = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}` as Hex;
}

export function luminance(hex: string): number {
  const [r8, g8, b8] = hexToRgb(hex);
  const r = linearChannel(r8);
  const g = linearChannel(g8);
  const b = linearChannel(b8);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export function bestOnColor(background: string): '#ffffff' | '#000000' {
  return contrast('#ffffff', background) >= contrast('#000000', background)
    ? '#ffffff'
    : '#000000';
}

export function hexToOklch(hex: string): OklchColor {
  const [r8, g8, b8] = hexToRgb(hex);
  const r = linearChannel(r8);
  const g = linearChannel(g8);
  const b = linearChannel(b8);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bLab = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

  const C = Math.hypot(a, bLab);
  const h = C < 1e-6 ? 0 : normalizeHue((Math.atan2(bLab, a) * 180) / Math.PI);

  return { L, C, h };
}

function oklchToLinearRgb(L: number, C: number, h: number): [number, number, number] {
  const rad = (normalizeHue(h) * Math.PI) / 180;
  const a = C * Math.cos(rad);
  const bLab = C * Math.sin(rad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * bLab;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * bLab;
  const s_ = L - 0.0894841775 * a - 1.291485548 * bLab;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const b = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  return [r, g, b];
}

function isInLinearSrgbGamut([r, g, b]: [number, number, number]): boolean {
  const eps = 1e-4;
  return r >= -eps && r <= 1 + eps && g >= -eps && g <= 1 + eps && b >= -eps && b <= 1 + eps;
}

/**
 * Converts OKLCH to the nearest in-gamut sRGB Hex by preserving lightness and hue
 * and binary-searching chroma down until all linear RGB channels fit [0, 1].
 */
export function oklchToHex(L: number, C: number, h: number): Hex {
  const clampedL = clamp(L, 0, 1);
  const clampedC = Math.max(0, C);
  const normH = normalizeHue(h);

  const direct = oklchToLinearRgb(clampedL, clampedC, normH);
  if (isInLinearSrgbGamut(direct)) {
    return rgbToHex(srgbChannel(direct[0]), srgbChannel(direct[1]), srgbChannel(direct[2]));
  }

  let lo = 0;
  let hi = clampedC;
  let best = oklchToLinearRgb(clampedL, 0, normH);
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    const candidate = oklchToLinearRgb(clampedL, mid, normH);
    if (isInLinearSrgbGamut(candidate)) {
      best = candidate;
      lo = mid;
    } else {
      hi = mid;
    }
  }

  return rgbToHex(srgbChannel(best[0]), srgbChannel(best[1]), srgbChannel(best[2]));
}

export function mixHexSrgb(a: Hex, b: Hex, t: number): Hex {
  const w = clamp(t, 0, 1);
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToHex(
    r1 + (r2 - r1) * w,
    g1 + (g2 - g1) * w,
    b1 + (b2 - b1) * w
  );
}

interface ScoredSwatch {
  key: keyof ExtractedPalette;
  hex: Hex;
  oklch: OklchColor;
  population: number;
  weight: number;
}

const SWATCH_KEYS: Array<keyof ExtractedPalette> = [
  'DarkMuted',
  'DarkVibrant',
  'Muted',
  'Vibrant',
  'LightVibrant',
  'LightMuted',
];

function collectSwatches(inputs: WeightedPaletteInput[]): ScoredSwatch[] {
  const out: ScoredSwatch[] = [];
  for (const { palette, weight } of inputs) {
    if (!palette || weight <= 0) continue;
    for (const key of SWATCH_KEYS) {
      const swatch = palette[key];
      if (!swatch || !isHex(swatch.hex)) continue;
      const pop = Number.isFinite(swatch.population) && swatch.population > 0 ? swatch.population : 0;
      out.push({
        key,
        hex: swatch.hex.toLowerCase() as Hex,
        oklch: hexToOklch(swatch.hex),
        population: pop,
        weight,
      });
    }
  }
  return out;
}

/**
 * Picks a coherent hue from a set of weighted swatches by clustering nearby hues
 * (within 38 degrees) rather than averaging opposing hues into neutral gray.
 * Prefers real swatches (population > 0) over Vibrant's synthetic 0-population slots.
 */
function pickClusteredHue(
  swatches: ScoredSwatch[],
  preferredHue?: number
): { hue: number; chroma: number } | null {
  const realChromatic = swatches.filter((s) => s.population > 0 && s.oklch.C >= 0.02);
  const chromatic = realChromatic.length > 0 ? realChromatic : swatches.filter((s) => s.oklch.C >= 0.02);
  if (chromatic.length === 0) return null;

  let bestScore = -1;
  let bestCluster: ScoredSwatch[] = [];

  for (const seed of chromatic) {
    const cluster = chromatic.filter((s) => hueDistance(seed.oklch.h, s.oklch.h) <= 38);
    let score = 0;
    for (const item of cluster) {
      const popFactor = Math.log10(item.population + 2);
      const chromaFactor = clamp(item.oklch.C / 0.16, 0.35, 1.35);
      const affinity =
        preferredHue !== undefined && hueDistance(item.oklch.h, preferredHue) <= 45 ? 1.15 : 1;
      score += item.weight * popFactor * chromaFactor * affinity;
    }
    if (score > bestScore) {
      bestScore = score;
      bestCluster = cluster;
    }
  }

  if (bestCluster.length === 0) return null;

  let sinSum = 0;
  let cosSum = 0;
  let chromaSum = 0;
  let weightSum = 0;

  for (const item of bestCluster) {
    const w = item.weight * Math.log10(item.population + 2) * (0.5 + item.oklch.C * 4);
    const rad = (item.oklch.h * Math.PI) / 180;
    sinSum += Math.sin(rad) * w;
    cosSum += Math.cos(rad) * w;
    chromaSum += item.oklch.C * w;
    weightSum += w;
  }

  if (weightSum <= 0) return null;
  const hue = normalizeHue((Math.atan2(sinSum, cosSum) * 180) / Math.PI);
  return { hue, chroma: chromaSum / weightSum };
}

function findPrimarySwatch(
  swatches: ScoredSwatch[],
  order: Array<keyof ExtractedPalette>
): ScoredSwatch | null {
  const realSwatches = swatches.filter((s) => s.population > 0);
  const pools = realSwatches.length > 0 ? [realSwatches, swatches] : [swatches];

  for (const pool of pools) {
    for (const key of order) {
      const matches = pool
        .filter((s) => s.key === key)
        .sort(
          (a, b) =>
            b.weight * Math.log10(b.population + 2) - a.weight * Math.log10(a.population + 2)
        );
      if (matches.length > 0) return matches[0];
    }
  }
  return swatches[0] ?? null;
}

/**
 * Ensures a text or UI token meets a minimum WCAG contrast ratio against a set of
 * background surfaces by adjusting OKLCH lightness upward (for dark themes).
 */
function ensureContrastOnDark(
  startL: number,
  C: number,
  h: number,
  surfaces: Hex[],
  minRatio: number,
  maxL = 0.98
): Hex {
  let L = clamp(startL, 0.05, maxL);
  let candidate = oklchToHex(L, C, h);
  for (let step = 0; step < 50; step++) {
    const worst = Math.min(...surfaces.map((s) => contrast(candidate, s)));
    if (worst >= minRatio) return candidate;
    L = Math.min(maxL, L + 0.015);
    // Slightly ease chroma near white so lightness gains contrast reliably
    const scaledC = L > 0.85 ? C * clamp((1 - L) / 0.15, 0.15, 1) : C;
    candidate = oklchToHex(L, scaledC, h);
    if (L >= maxL) break;
  }
  return candidate;
}

interface CtaColors {
  accent: Hex;
  accentHover: Hex;
  accentEnd: Hex;
  onAccent: '#ffffff' | '#000000';
}

function minGradientContrast(start: Hex, end: Hex, onColor: Hex): number {
  const stops = [0, 0.25, 0.5, 0.75, 1];
  return Math.min(...stops.map((t) => contrast(mixHexSrgb(start, end, t), onColor)));
}

/**
 * Solves for accent, accentEnd, accentHover, and a single shared `onAccent` text color
 * such that:
 * - accent contrasts >= 3.0:1 against page background and card surface
 * - accent, accentHover, accentEnd, and all gradient midpoints contrast >= 4.55:1 against onAccent
 */
function solveCtaColors(
  baseL: number,
  baseC: number,
  hue: number,
  background: Hex,
  surface: Hex,
  isMonochrome: boolean
): CtaColors {
  const minTextContrast = 4.6;
  const minSurfaceContrast = 3.0;
  const endHueShift = isMonochrome ? 0 : 14;
  const targetC = isMonochrome ? Math.min(baseC, 0.008) : clamp(baseC, 0.09, 0.19);

  const trySolve = (onAccent: '#ffffff' | '#000000'): (CtaColors & { dist: number }) | null => {
    // Search lightness values in valid range for the chosen text color
    const candidates: Array<CtaColors & { dist: number }> = [];
    const lStart = onAccent === '#ffffff' ? 0.36 : 0.66;
    const lEnd = onAccent === '#ffffff' ? 0.62 : 0.90;

    for (let L = lStart; L <= lEnd + 1e-6; L += 0.015) {
      const accent = oklchToHex(L, targetC, hue);
      if (contrast(accent, onAccent) < minTextContrast) continue;
      if (contrast(accent, background) < minSurfaceContrast) continue;
      if (contrast(accent, surface) < minSurfaceContrast) continue;

      const endL = onAccent === '#ffffff' ? clamp(L - 0.035, 0.30, 0.62) : clamp(L + 0.035, 0.66, 0.93);
      const endC = isMonochrome ? targetC : clamp(targetC * 1.04, 0.09, 0.20);
      const accentEnd = oklchToHex(endL, endC, hue + endHueShift);

      if (minGradientContrast(accent, accentEnd, onAccent) < minTextContrast) continue;
      if (contrast(accentEnd, surface) < 2.6) continue;

      const hoverL = onAccent === '#ffffff' ? clamp(L - 0.045, 0.28, 0.60) : clamp(L + 0.045, 0.68, 0.94);
      const accentHover = oklchToHex(hoverL, targetC, hue);
      if (contrast(accentHover, onAccent) < minTextContrast) continue;

      candidates.push({
        accent,
        accentHover,
        accentEnd,
        onAccent,
        dist: Math.abs(L - baseL),
      });
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.dist - b.dist);
    return candidates[0];
  };

  if (isMonochrome) {
    // Monochrome titles look cleanest with a refined light-silver accent + crisp black text
    const lightSilver = trySolve('#000000');
    if (lightSilver) {
      const { accent, accentHover, accentEnd, onAccent } = lightSilver;
      return { accent, accentHover, accentEnd, onAccent };
    }
  }

  const withWhite = trySolve('#ffffff');
  const withBlack = trySolve('#000000');

  if (withWhite && withBlack) {
    // Prefer whichever stays closer to the artwork's natural lightness, with a mild preference
    // for white text on mid-dark accents (classic cinema button feel) unless clearly bright/pastel.
    const whitePenalty = baseL >= 0.7 ? 0.06 : 0;
    const picked = withWhite.dist + whitePenalty <= withBlack.dist ? withWhite : withBlack;
    return {
      accent: picked.accent,
      accentHover: picked.accentHover,
      accentEnd: picked.accentEnd,
      onAccent: picked.onAccent,
    };
  }

  if (withWhite) {
    return {
      accent: withWhite.accent,
      accentHover: withWhite.accentHover,
      accentEnd: withWhite.accentEnd,
      onAccent: withWhite.onAccent,
    };
  }

  if (withBlack) {
    return {
      accent: withBlack.accent,
      accentHover: withBlack.accentHover,
      accentEnd: withBlack.accentEnd,
      onAccent: withBlack.onAccent,
    };
  }

  // Ultra-safe deterministic fallback (high-contrast silver-white CTA)
  const fallbackAccent = oklchToHex(0.84, isMonochrome ? 0.005 : 0.06, hue);
  const fallbackHover = oklchToHex(0.88, isMonochrome ? 0.005 : 0.06, hue);
  const fallbackEnd = oklchToHex(0.80, isMonochrome ? 0.005 : 0.07, hue + endHueShift);
  return {
    accent: fallbackAccent,
    accentHover: fallbackHover,
    accentEnd: fallbackEnd,
    onAccent: bestOnColor(fallbackAccent),
  };
}

/**
 * Derives a complete, accessible dark cinematic `MovieTheme` from one or more
 * extracted palettes (with optional weights, e.g. 0.7 hero + 0.15 extra backdrops).
 * Returns null if no usable swatches exist.
 */
export function deriveMovieThemeFromPalettes(inputs: WeightedPaletteInput[]): MovieTheme | null {
  const swatches = collectSwatches(inputs);
  if (swatches.length === 0) return null;

  // Determine whether artwork is effectively monochrome / archival grayscale
  const maxChroma = Math.max(...swatches.map((s) => s.oklch.C));
  const weightedChroma =
    swatches.reduce((acc, s) => acc + s.oklch.C * s.weight * Math.log10(s.population + 10), 0) /
    Math.max(
      1e-6,
      swatches.reduce((acc, s) => acc + s.weight * Math.log10(s.population + 10), 0)
    );
  const isMonochrome = maxChroma < 0.032 || (maxChroma < 0.045 && weightedChroma < 0.02);

  // 1. Background foundation hue from DarkMuted -> DarkVibrant -> Muted -> any
  const bgSeed = findPrimarySwatch(swatches, [
    'DarkMuted',
    'DarkVibrant',
    'Muted',
    'Vibrant',
    'LightMuted',
    'LightVibrant',
  ]);
  if (!bgSeed) return null;

  const darkSwatches = swatches.filter(
    (s) => s.key === 'DarkMuted' || s.key === 'DarkVibrant' || s.key === 'Muted'
  );
  const bgCluster = isMonochrome
    ? null
    : pickClusteredHue(darkSwatches.length > 0 ? darkSwatches : swatches, bgSeed.oklch.h);

  const bgHue = isMonochrome ? bgSeed.oklch.h : (bgCluster?.hue ?? bgSeed.oklch.h);
  const rawBgChroma = isMonochrome ? 0.004 : (bgCluster?.chroma ?? bgSeed.oklch.C);

  // Target dark foundation OKLCH lightness ~0.15–0.19 (spec: 0.13–0.22)
  const bgL = clamp(0.145 + clamp(bgSeed.oklch.L, 0.05, 0.55) * 0.06, 0.145, 0.185);
  const bgC = isMonochrome ? 0.004 : clamp(rawBgChroma * 0.36, 0.012, 0.036);
  const background = oklchToHex(bgL, bgC, bgHue);

  // Surfaces stepped cleanly above background (surface ~0.21–0.25, raised ~0.27–0.31)
  const surfaceL = clamp(bgL + 0.055, 0.20, 0.25);
  const surfaceC = isMonochrome ? 0.005 : clamp(bgC * 1.05, 0.012, 0.040);
  const surface = oklchToHex(surfaceL, surfaceC, bgHue);

  const surfaceRaisedL = clamp(surfaceL + 0.055, 0.26, 0.31);
  const surfaceRaisedC = isMonochrome ? 0.006 : clamp(bgC * 1.08, 0.012, 0.044);
  const surfaceRaised = oklchToHex(surfaceRaisedL, surfaceRaisedC, bgHue);

  // Hero shade: darker tinted overlay that smoothly terminates in `background`
  const heroShade = oklchToHex(clamp(bgL - 0.045, 0.08, 0.13), bgC * 0.85, bgHue);

  // 2. Accent selection from Vibrant / Muted / LightVibrant / DarkVibrant with hue clustering
  const accentCandidates = swatches.filter(
    (s) =>
      s.key === 'Vibrant' ||
      s.key === 'LightVibrant' ||
      s.key === 'Muted' ||
      s.key === 'DarkVibrant'
  );
  const accentSeed = findPrimarySwatch(
    accentCandidates.length > 0 ? accentCandidates : swatches,
    ['Vibrant', 'LightVibrant', 'Muted', 'DarkVibrant', 'LightMuted', 'DarkMuted']
  );

  const accentCluster = isMonochrome
    ? null
    : pickClusteredHue(
        accentCandidates.length > 0 ? accentCandidates : swatches,
        accentSeed?.oklch.h
      );

  const accentHue = isMonochrome
    ? bgHue
    : (accentCluster?.hue ?? accentSeed?.oklch.h ?? bgHue);
  const accentBaseC = isMonochrome
    ? 0.006
    : clamp(accentCluster?.chroma ?? accentSeed?.oklch.C ?? 0.12, 0.08, 0.19);
  const accentBaseL = isMonochrome
    ? 0.78
    : clamp(accentSeed?.oklch.L ?? 0.62, 0.42, 0.82);

  const cta = solveCtaColors(
    accentBaseL,
    accentBaseC,
    accentHue,
    background,
    surface,
    isMonochrome
  );

  // 3. Foreground and Muted Foreground with strict contrast verification
  const foreground = ensureContrastOnDark(
    0.965,
    isMonochrome ? 0.002 : 0.009,
    bgHue,
    [background, surface, surfaceRaised],
    10.0,
    0.995
  );

  const mutedForeground = ensureContrastOnDark(
    0.76,
    isMonochrome ? 0.004 : 0.020,
    bgHue,
    [background, surface, surfaceRaised],
    4.65,
    0.92
  );

  // 4. Accessible link color against background, surface, and raised surface
  const link = ensureContrastOnDark(
    0.76,
    isMonochrome ? 0.008 : clamp(accentBaseC * 0.9, 0.09, 0.16),
    accentHue,
    [background, surface, surfaceRaised],
    4.65,
    0.94
  );

  // 5. Tinted border and high-visibility focus ring (>= 3.1:1 against dark surfaces)
  const borderL = clamp(surfaceRaisedL + 0.12, 0.37, 0.44);
  const border = oklchToHex(
    borderL,
    isMonochrome ? 0.006 : clamp(bgC * 1.15, 0.015, 0.045),
    bgHue
  );

  const ring = ensureContrastOnDark(
    0.70,
    isMonochrome ? 0.008 : clamp(accentBaseC, 0.09, 0.18),
    accentHue,
    [background, surface, surfaceRaised],
    3.2,
    0.92
  );

  return {
    schemaVersion: MOVIE_THEME_SCHEMA_VERSION,
    background,
    surface,
    surfaceRaised,
    foreground,
    mutedForeground,
    accent: cta.accent,
    accentHover: cta.accentHover,
    accentEnd: cta.accentEnd,
    onAccent: cta.onAccent,
    link,
    border,
    ring,
    heroShade,
  } satisfies MovieTheme;
}

/**
 * Convenience wrapper for single-image palette derivation.
 */
export function deriveMovieTheme(palette: ExtractedPalette): MovieTheme | null {
  return deriveMovieThemeFromPalettes([{ palette, weight: 1 }]);
}
