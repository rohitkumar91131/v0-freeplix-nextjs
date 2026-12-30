import type { CSSProperties } from 'react';

export type Hex = `#${string}`;
export type MediaType = 'movie' | 'tv';

export const MOVIE_THEME_SCHEMA_VERSION = 1 as const;
export const MOVIE_THEME_ALGORITHM_VERSION = 1 as const;

export interface MovieTheme {
  schemaVersion: 1;
  background: Hex;
  surface: Hex;
  surfaceRaised: Hex;
  foreground: Hex;
  mutedForeground: Hex;
  accent: Hex;
  accentHover: Hex;
  accentEnd: Hex;
  onAccent: Hex;
  link: Hex;
  border: Hex;
  ring: Hex;
  heroShade: Hex;
}

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

export function isHex(value: unknown): value is Hex {
  return typeof value === 'string' && HEX_COLOR_RE.test(value);
}

function normalizeHex(value: unknown): Hex | null {
  if (!isHex(value)) return null;
  return value.toLowerCase() as Hex;
}

/**
 * Runtime validator for untrusted theme objects (e.g. MongoDB cache or API responses).
 * Never accepts arbitrary CSS strings or malformed hex values.
 */
export function parseMovieTheme(value: unknown): MovieTheme | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Record<string, unknown>;
  if (candidate.schemaVersion !== MOVIE_THEME_SCHEMA_VERSION) return null;

  const background = normalizeHex(candidate.background);
  const surface = normalizeHex(candidate.surface);
  const surfaceRaised = normalizeHex(candidate.surfaceRaised);
  const foreground = normalizeHex(candidate.foreground);
  const mutedForeground = normalizeHex(candidate.mutedForeground);
  const accent = normalizeHex(candidate.accent);
  const accentHover = normalizeHex(candidate.accentHover);
  const accentEnd = normalizeHex(candidate.accentEnd);
  const onAccent = normalizeHex(candidate.onAccent);
  const link = normalizeHex(candidate.link);
  const border = normalizeHex(candidate.border);
  const ring = normalizeHex(candidate.ring);
  const heroShade = normalizeHex(candidate.heroShade);

  if (
    !background ||
    !surface ||
    !surfaceRaised ||
    !foreground ||
    !mutedForeground ||
    !accent ||
    !accentHover ||
    !accentEnd ||
    !onAccent ||
    !link ||
    !border ||
    !ring ||
    !heroShade
  ) {
    return null;
  }

  return {
    schemaVersion: MOVIE_THEME_SCHEMA_VERSION,
    background,
    surface,
    surfaceRaised,
    foreground,
    mutedForeground,
    accent,
    accentHover,
    accentEnd,
    onAccent,
    link,
    border,
    ring,
    heroShade,
  } satisfies MovieTheme;
}

/**
 * Maps a validated MovieTheme into scoped CSS custom properties matching
 * Tailwind v4's `@theme inline` tokens in `app/globals.css`.
 * Returns an empty object when `theme` is null so baseline tokens remain untouched.
 */
export function themeStyle(theme: MovieTheme | null): CSSProperties {
  if (!theme) return {};

  const vars = {
    '--background': theme.background,
    '--foreground': theme.foreground,
    '--card': theme.surface,
    '--card-foreground': theme.foreground,
    '--popover': theme.surfaceRaised,
    '--popover-foreground': theme.foreground,
    '--primary': theme.accent,
    '--primary-foreground': theme.onAccent,
    '--secondary': theme.surfaceRaised,
    '--secondary-foreground': theme.foreground,
    '--muted': theme.surfaceRaised,
    '--muted-foreground': theme.mutedForeground,
    '--accent': theme.accent,
    '--accent-foreground': theme.onAccent,
    '--border': theme.border,
    '--input': theme.surfaceRaised,
    '--ring': theme.ring,
    '--movie-accent-hover': theme.accentHover,
    '--movie-accent-end': theme.accentEnd,
    '--movie-link': theme.link,
    '--movie-hero-shade': theme.heroShade,
    '--movie-surface': theme.surface,
    '--movie-surface-raised': theme.surfaceRaised,
  } satisfies Record<`--${string}`, Hex>;

  return vars as CSSProperties;
}
