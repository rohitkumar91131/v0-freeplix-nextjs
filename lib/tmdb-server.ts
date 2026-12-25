/**
 * Server-side TMDB client factory and SSR data helpers.
 * Uses TMDB_API_KEY so the key never reaches the browser.
 * All feed helpers fetch from TMDB first, then test and filter out
 * movies/shows the user has already watched right on the server.
 */
import {
  TMDBClient,
  TMDBMovie,
  TMDBTVShow,
  TMDBPerson,
  TMDBPersonSummary,
  TMDBCollection,
} from './tmdb';

export type NewCategory = 'all' | 'movies' | 'shows' | 'airing-today' | 'upcoming';
export type BrowseMode = 'popular' | 'top_rated' | 'trending';

export type NewReleaseItem =
  | (TMDBMovie & { media_type: 'movie'; badge: string })
  | (TMDBTVShow & { media_type: 'tv'; badge: string });

const MIN_UNWATCHED_BATCH = 12;
const MAX_BACKFILL_PAGES = 4;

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

async function fetchNewReleasesSinglePage(
  client: TMDBClient,
  category: NewCategory,
  page: number
): Promise<{ items: NewReleaseItem[]; totalPages: number }> {
  if (category === 'movies') {
    const data = await client.getNowPlayingMovies(page);
    const items: NewReleaseItem[] = (data.results ?? []).map((movie) => ({
      ...movie,
      media_type: 'movie',
      badge: 'New Movie',
    }));
    return { items, totalPages: data.total_pages ?? 1 };
  }

  if (category === 'shows') {
    const data = await client.getOnTheAirTVShows(page);
    const items: NewReleaseItem[] = (data.results ?? []).map((show) => ({
      ...show,
      media_type: 'tv',
      badge: 'On Air',
    }));
    return { items, totalPages: data.total_pages ?? 1 };
  }

  if (category === 'airing-today') {
    const data = await client.getAiringTodayTVShows(page);
    const items: NewReleaseItem[] = (data.results ?? []).map((show) => ({
      ...show,
      media_type: 'tv',
      badge: 'Airing Today',
    }));
    return { items, totalPages: data.total_pages ?? 1 };
  }

  if (category === 'upcoming') {
    const data = await client.getUpcomingMovies(page);
    const items: NewReleaseItem[] = (data.results ?? []).map((movie) => ({
      ...movie,
      media_type: 'movie',
      badge: 'Upcoming',
    }));
    return { items, totalPages: data.total_pages ?? 1 };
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

  return {
    items: interleave(movies, shows),
    totalPages: Math.max(moviesData.total_pages ?? 1, showsData.total_pages ?? 1),
  };
}

export async function getServerNewReleases(
  category: NewCategory = 'all',
  startPage = 1,
  watchedKeys: Set<string> = new Set()
): Promise<{ results: NewReleaseItem[]; page: number; nextPage: number; hasMore: boolean }> {
  const client = getServerTMDBClient();
  const collected: NewReleaseItem[] = [];
  const seenKeys = new Set<string>();

  let currentPage = Math.max(1, Math.floor(startPage));
  let totalPages = currentPage;
  let pagesFetched = 0;

  while (pagesFetched < MAX_BACKFILL_PAGES) {
    const { items, totalPages: tmdbTotalPages } = await fetchNewReleasesSinglePage(
      client,
      category,
      currentPage
    );
    totalPages = tmdbTotalPages;
    pagesFetched += 1;

    for (const item of items) {
      const key = `${item.media_type}-${item.id}`;
      if (watchedKeys.has(key) || seenKeys.has(key)) continue;
      seenKeys.add(key);
      collected.push(item);
    }

    if (currentPage >= totalPages || collected.length >= MIN_UNWATCHED_BATCH || watchedKeys.size === 0) {
      break;
    }
    currentPage += 1;
  }

  return {
    results: collected,
    page: startPage,
    nextPage: currentPage + 1,
    hasMore: currentPage < totalPages,
  };
}

export async function getServerDiscoverMovies(options: {
  page?: number;
  mode?: BrowseMode;
  genreId?: number | null;
  language?: string | null;
  watchedKeys?: Set<string>;
}): Promise<{ results: TMDBMovie[]; page: number; nextPage: number; hasMore: boolean }> {
  const {
    page: startPage = 1,
    mode = 'popular',
    genreId = null,
    language = null,
    watchedKeys = new Set(),
  } = options;
  const client = getServerTMDBClient();
  const collected: TMDBMovie[] = [];
  const seenIds = new Set<number>();

  let currentPage = Math.max(1, Math.floor(startPage));
  let totalPages = currentPage;
  let pagesFetched = 0;

  while (pagesFetched < MAX_BACKFILL_PAGES) {
    let data: { results: TMDBMovie[]; total_pages: number };
    if (genreId || language) {
      const sortBy = mode === 'top_rated' ? 'vote_average.desc' : 'popularity.desc';
      data = await client.discoverMoviesPage({ page: currentPage, genreId, language, sortBy });
    } else if (mode === 'top_rated') {
      data = await client.getTopRatedMoviesPage(currentPage);
    } else if (mode === 'trending') {
      data = await client.getTrendingMoviesPage(currentPage);
    } else {
      data = await client.getPopularMoviesPage(currentPage);
    }

    totalPages = data.total_pages ?? 1;
    pagesFetched += 1;

    for (const movie of data.results ?? []) {
      if (watchedKeys.has(`movie-${movie.id}`) || seenIds.has(movie.id)) continue;
      seenIds.add(movie.id);
      collected.push(movie);
    }

    if (currentPage >= totalPages || collected.length >= MIN_UNWATCHED_BATCH || watchedKeys.size === 0) {
      break;
    }
    currentPage += 1;
  }

  return {
    results: collected,
    page: startPage,
    nextPage: currentPage + 1,
    hasMore: currentPage < totalPages,
  };
}

export async function getServerDiscoverTVShows(options: {
  page?: number;
  mode?: BrowseMode;
  genreId?: number | null;
  language?: string | null;
  watchedKeys?: Set<string>;
}): Promise<{ results: TMDBTVShow[]; page: number; nextPage: number; hasMore: boolean }> {
  const {
    page: startPage = 1,
    mode = 'popular',
    genreId = null,
    language = null,
    watchedKeys = new Set(),
  } = options;
  const client = getServerTMDBClient();
  const collected: TMDBTVShow[] = [];
  const seenIds = new Set<number>();

  let currentPage = Math.max(1, Math.floor(startPage));
  let totalPages = currentPage;
  let pagesFetched = 0;

  while (pagesFetched < MAX_BACKFILL_PAGES) {
    let data: { results: TMDBTVShow[]; total_pages: number };
    if (genreId || language) {
      const sortBy = mode === 'top_rated' ? 'vote_average.desc' : 'popularity.desc';
      data = await client.discoverTVShowsPage({ page: currentPage, genreId, language, sortBy });
    } else if (mode === 'top_rated') {
      data = await client.getTopRatedTVShowsPage(currentPage);
    } else if (mode === 'trending') {
      data = await client.getTrendingTVShowsPage(currentPage);
    } else {
      data = await client.getPopularTVShowsPage(currentPage);
    }

    totalPages = data.total_pages ?? 1;
    pagesFetched += 1;

    for (const show of data.results ?? []) {
      if (watchedKeys.has(`tv-${show.id}`) || seenIds.has(show.id)) continue;
      seenIds.add(show.id);
      collected.push(show);
    }

    if (currentPage >= totalPages || collected.length >= MIN_UNWATCHED_BATCH || watchedKeys.size === 0) {
      break;
    }
    currentPage += 1;
  }

  return {
    results: collected,
    page: startPage,
    nextPage: currentPage + 1,
    hasMore: currentPage < totalPages,
  };
}

export async function getServerPopularMovies(startPage = 1, watchedKeys: Set<string> = new Set()) {
  return getServerDiscoverMovies({ page: startPage, mode: 'popular', watchedKeys });
}

export async function getServerPopularTVShows(startPage = 1, watchedKeys: Set<string> = new Set()) {
  return getServerDiscoverTVShows({ page: startPage, mode: 'popular', watchedKeys });
}

export async function safeGetServerNewReleases(
  category: NewCategory = 'all',
  page = 1,
  watchedKeys: Set<string> = new Set()
) {
  try {
    return await getServerNewReleases(category, page, watchedKeys);
  } catch (err) {
    console.error('[SSR] Failed to fetch new releases:', err);
    return { results: [] as NewReleaseItem[], page, nextPage: page + 1, hasMore: false };
  }
}

export async function safeGetServerPopularMovies(page = 1, watchedKeys: Set<string> = new Set()) {
  try {
    return await getServerPopularMovies(page, watchedKeys);
  } catch (err) {
    console.error('[SSR] Failed to fetch popular movies:', err);
    return { results: [] as TMDBMovie[], page, nextPage: page + 1, hasMore: false };
  }
}

export async function safeGetServerPopularTVShows(page = 1, watchedKeys: Set<string> = new Set()) {
  try {
    return await getServerPopularTVShows(page, watchedKeys);
  } catch (err) {
    console.error('[SSR] Failed to fetch popular TV shows:', err);
    return { results: [] as TMDBTVShow[], page, nextPage: page + 1, hasMore: false };
  }
}

export async function safeGetServerSearch(
  query: string,
  type: 'all' | 'movie' | 'tv' = 'all',
  page = 1
): Promise<{ results: (TMDBMovie | TMDBTVShow)[]; people: TMDBPersonSummary[] }> {
  if (!query.trim()) return { results: [], people: [] };
  try {
    const client = getServerTMDBClient();
    const { movies, tvShows, people } = await client.searchMulti(query, type, page);
    return { results: [...movies, ...tvShows], people };
  } catch (err) {
    console.error('[SSR] Failed to run search:', err);
    return { results: [], people: [] };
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

export async function safeGetServerPersonDetails(id: number): Promise<TMDBPerson | null> {
  if (!Number.isFinite(id) || id <= 0) return null;
  try {
    const client = getServerTMDBClient();
    return await client.getPersonDetails(id);
  } catch (err) {
    console.error(`[SSR] Failed to fetch person ${id}:`, err);
    return null;
  }
}

export async function safeGetServerCollectionDetails(id: number): Promise<TMDBCollection | null> {
  if (!Number.isFinite(id) || id <= 0) return null;
  try {
    const client = getServerTMDBClient();
    return await client.getCollectionDetails(id);
  } catch (err) {
    console.error(`[SSR] Failed to fetch collection ${id}:`, err);
    return null;
  }
}
