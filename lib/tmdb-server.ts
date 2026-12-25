/**
 * Server-side TMDB client factory and SSR data helpers.
 * Uses TMDB_API_KEY so the key never reaches the browser.
 */
import { TMDBClient, TMDBMovie, TMDBTVShow } from './tmdb';

export type NewCategory = 'all' | 'movies' | 'shows' | 'upcoming';

export type NewReleaseItem =
  | (TMDBMovie & { media_type: 'movie'; badge: string })
  | (TMDBTVShow & { media_type: 'tv'; badge: string });

export function getServerTMDBClient(): TMDBClient {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) {
    throw new Error(
      'TMDB API key not configured. Set TMDB_API_KEY in your environment variables.'
    );
  }
  return new TMDBClient(apiKey);
}

export function tmdbErrorResponse(err: any) {
  const message = err?.response?.data?.status_message || err?.message || 'TMDB request failed';
  const status = err?.response?.status || 500;
  return Response.json({ error: message }, { status });
}

function interleave<T>(first: T[], second: T[]): T[] {
  const merged: T[] = [];
  const maxLen = Math.max(first.length, second.length);
  for (let i = 0; i < maxLen; i++) {
    if (i < first.length) merged.push(first[i]);
    if (i < second.length) merged.push(second[i]);
  }
  return merged;
}

export async function getServerNewReleases(
  category: NewCategory = 'all',
  page = 1
): Promise<{ results: NewReleaseItem[]; page: number; hasMore: boolean }> {
  const client = getServerTMDBClient();

  if (category === 'movies') {
    const data = await client.getNowPlayingMovies(page);
    const results: NewReleaseItem[] = (data.results ?? []).map((movie) => ({
      ...movie,
      media_type: 'movie',
      badge: 'New Movie',
    }));
    return { results, page, hasMore: page < (data.total_pages ?? 1) };
  }

  if (category === 'shows') {
    const data = await client.getOnTheAirTVShows(page);
    const results: NewReleaseItem[] = (data.results ?? []).map((show) => ({
      ...show,
      media_type: 'tv',
      badge: 'On Air',
    }));
    return { results, page, hasMore: page < (data.total_pages ?? 1) };
  }

  if (category === 'upcoming') {
    const data = await client.getUpcomingMovies(page);
    const results: NewReleaseItem[] = (data.results ?? []).map((movie) => ({
      ...movie,
      media_type: 'movie',
      badge: 'Upcoming',
    }));
    return { results, page, hasMore: page < (data.total_pages ?? 1) };
  }

  const [moviesData, showsData] = await Promise.all([
    client.getNowPlayingMovies(page),
    client.getOnTheAirTVShows(page),
  ]);

  const movies: NewReleaseItem[] = (moviesData.results ?? []).map((movie) => ({
    ...movie,
    media_type: 'movie',
    badge: 'New Movie',
  }));

  const shows: NewReleaseItem[] = (showsData.results ?? []).map((show) => ({
    ...show,
    media_type: 'tv',
    badge: 'On Air',
  }));

  const results = interleave(movies, shows);
  const maxPages = Math.max(moviesData.total_pages ?? 1, showsData.total_pages ?? 1);

  return { results, page, hasMore: page < maxPages };
}

export async function safeGetServerNewReleases(category: NewCategory = 'all', page = 1) {
  try {
    return await getServerNewReleases(category, page);
  } catch (err) {
    console.error('[SSR] Failed to fetch new releases:', err);
    return { results: [] as NewReleaseItem[], page, hasMore: false };
  }
}

export async function safeGetServerPopularMovies(page = 1): Promise<TMDBMovie[]> {
  try {
    const client = getServerTMDBClient();
    return await client.getPopularMovies(page);
  } catch (err) {
    console.error('[SSR] Failed to fetch popular movies:', err);
    return [];
  }
}

export async function safeGetServerPopularTVShows(page = 1): Promise<TMDBTVShow[]> {
  try {
    const client = getServerTMDBClient();
    return await client.getPopularTVShows(page);
  } catch (err) {
    console.error('[SSR] Failed to fetch popular TV shows:', err);
    return [];
  }
}

export async function safeGetServerSearch(
  query: string,
  type: 'all' | 'movie' | 'tv' = 'all',
  page = 1
): Promise<(TMDBMovie | TMDBTVShow)[]> {
  if (!query.trim()) return [];
  try {
    const client = getServerTMDBClient();
    const { movies, tvShows } = await client.searchMulti(query, type, page);
    return [...movies, ...tvShows];
  } catch (err) {
    console.error('[SSR] Failed to run search:', err);
    return [];
  }
}

export async function safeGetServerMediaDetails(
  type: 'movie' | 'tv',
  id: number
): Promise<TMDBMovie | TMDBTVShow | null> {
  if (!Number.isFinite(id) || id <= 0) return null;
  try {
    const client = getServerTMDBClient();
    return type === 'movie'
      ? await client.getMovieDetails(id)
      : await client.getTVShowDetails(id);
  } catch (err) {
    console.error(`[SSR] Failed to fetch ${type} ${id}:`, err);
    return null;
  }
}
