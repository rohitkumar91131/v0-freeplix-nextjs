/**
 * Client-safe TMDB image URL helper.
 * Constructs TMDB image URLs without needing an API key — image CDN is public.
 */
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';

export type TMDBImageSize = 'w92' | 'w154' | 'w185' | 'w342' | 'w500' | 'w780' | 'original';

export function getTMDBImageUrl(
  path: string | null | undefined,
  size: TMDBImageSize = 'w500'
): string | null {
  if (!path) return null;
  return `${TMDB_IMAGE_BASE}/${size}${path}`;
}
