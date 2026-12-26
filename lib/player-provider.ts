/**
 * Server-side VegaPlay redirect URL builder and validator.
 * Uses TMDB -> IMDb ID mapping (never title-name matching) and validates HTTPS + origin.
 */

const DEFAULT_VEGAPLAY_ORIGIN = 'https://vegaplay.im';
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

export function getVegaPlayOrigin(): string {
  return normalizeHttpsOrigin(process.env.VEGAPLAY_ORIGIN) ?? DEFAULT_VEGAPLAY_ORIGIN;
}

function formatTwoDigitNumber(raw: string | number | undefined, fallback = 1): string {
  const parsed = Number(raw);
  const valid = Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
  return String(valid).padStart(2, '0');
}

/**
 * Builds and validates the VegaPlay watch/series URL for a given media type and IMDb ID.
 * - Movie:  https://vegaplay.im/watch/{imdbId}
 * - Series: https://vegaplay.im/series/{imdbId}/s-01/ep-01
 */
export function buildVegaPlayWatchUrl(
  type: 'movie' | 'tv',
  imdbId: string | null | undefined,
  season?: string | number,
  episode?: string | number
): string | null {
  if (!imdbId || !IMDB_ID_PATTERN.test(imdbId.trim())) {
    return null;
  }

  const origin = getVegaPlayOrigin();
  const safeImdbId = encodeURIComponent(imdbId.trim());
  const path =
    type === 'movie'
      ? `/watch/${safeImdbId}`
      : `/series/${safeImdbId}/s-${formatTwoDigitNumber(season, 1)}/ep-${formatTwoDigitNumber(episode, 1)}`;

  try {
    const url = new URL(path, origin);
    if (url.protocol !== 'https:' || url.origin !== origin) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}
