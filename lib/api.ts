/**
 * Client-side helpers that call our backend API routes.
 * All TMDB data flows through these — the TMDB API key never reaches the browser.
 */

// ── TMDB ──────────────────────────────────────────────────────────────────

export async function fetchPopularMovies(page = 1) {
  const res = await fetch(`/api/tmdb/movies/popular?page=${page}`);
  if (!res.ok) throw new Error('Failed to fetch popular movies');
  return res.json() as Promise<{ results: any[]; page: number; nextPage?: number; hasMore?: boolean }>;
}

export async function fetchTrendingMovies(page = 1) {
  const res = await fetch(`/api/tmdb/movies/trending?page=${page}`);
  if (!res.ok) throw new Error('Failed to fetch trending movies');
  return res.json() as Promise<{ results: any[]; page: number }>;
}

export async function fetchMovieDetails(id: number) {
  const res = await fetch(`/api/tmdb/movies/${id}`);
  if (!res.ok) throw new Error('Failed to fetch movie details');
  return res.json();
}

export async function fetchMovieRecommendations(id: number, page = 1) {
  const res = await fetch(`/api/tmdb/movies/${id}/recommendations?page=${page}`);
  if (!res.ok) throw new Error('Failed to fetch movie recommendations');
  return res.json() as Promise<{ results: any[]; page: number }>;
}

export async function fetchPopularTVShows(page = 1) {
  const res = await fetch(`/api/tmdb/tv/popular?page=${page}`);
  if (!res.ok) throw new Error('Failed to fetch popular TV shows');
  return res.json() as Promise<{ results: any[]; page: number; nextPage?: number; hasMore?: boolean }>;
}

export async function fetchTrendingTVShows(page = 1) {
  const res = await fetch(`/api/tmdb/tv/trending?page=${page}`);
  if (!res.ok) throw new Error('Failed to fetch trending TV shows');
  return res.json() as Promise<{ results: any[]; page: number }>;
}

export async function fetchTVShowDetails(id: number) {
  const res = await fetch(`/api/tmdb/tv/${id}`);
  if (!res.ok) throw new Error('Failed to fetch TV show details');
  return res.json();
}

export async function fetchTVRecommendations(id: number, page = 1) {
  const res = await fetch(`/api/tmdb/tv/${id}/recommendations?page=${page}`);
  if (!res.ok) throw new Error('Failed to fetch TV recommendations');
  return res.json() as Promise<{ results: any[]; page: number }>;
}

export async function fetchSeasonDetails(tvId: number, season: number) {
  const res = await fetch(`/api/tmdb/tv/${tvId}/season/${season}`);
  if (!res.ok) throw new Error('Failed to fetch season details');
  return res.json();
}

export async function fetchEpisodeDetails(tvId: number, season: number, episode: number) {
  const res = await fetch(`/api/tmdb/tv/${tvId}/season/${season}/episode/${episode}`);
  if (!res.ok) throw new Error('Failed to fetch episode details');
  return res.json();
}

export async function fetchSearch(query: string, type: 'all' | 'movie' | 'tv' = 'all', page = 1) {
  const params = new URLSearchParams({ q: query, type, page: String(page) });
  const res = await fetch(`/api/tmdb/search?${params}`);
  if (!res.ok) throw new Error('Search failed');
  return res.json() as Promise<{ movies: any[]; tvShows: any[]; people?: any[] }>;
}

export type NewReleaseCategory = 'all' | 'movies' | 'shows' | 'airing-today' | 'upcoming';

export async function fetchNewReleases(category: NewReleaseCategory = 'all', page = 1) {
  const params = new URLSearchParams({ category, page: String(page) });
  const res = await fetch(`/api/tmdb/new?${params}`);
  if (!res.ok) throw new Error('Failed to fetch new releases');
  return res.json() as Promise<{ results: any[]; page: number; nextPage?: number; hasMore: boolean }>;
}

export type BrowseMode = 'popular' | 'top_rated' | 'trending';

export async function fetchDiscoverMedia(options: {
  type: 'movie' | 'tv';
  mode?: BrowseMode;
  genreId?: number | null;
  language?: string | null;
  page?: number;
}) {
  const params = new URLSearchParams({
    type: options.type,
    mode: options.mode || 'popular',
    page: String(options.page || 1),
  });
  if (options.genreId) params.set('genre', String(options.genreId));
  if (options.language) params.set('language', options.language);
  const res = await fetch(`/api/tmdb/discover?${params}`);
  if (!res.ok) throw new Error('Failed to fetch discover media');
  return res.json() as Promise<{ results: any[]; page: number; nextPage?: number; hasMore: boolean }>;
}

// ── User data ──────────────────────────────────────────────────────────────

async function postUserApi(url: string, body: unknown, method: 'POST' | 'PUT' = 'POST') {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Request to ${url} failed (${res.status}): ${text}`);
  }
}

export async function apiFavorite(action: 'add' | 'remove', item: any) {
  await postUserApi('/api/user/favorites', { action, item });
}

export async function apiHistory(action: 'add' | 'remove' | 'clear', item?: any) {
  await postUserApi('/api/user/history', { action, item });
}

export async function apiWatched(action: 'add' | 'remove', item: any) {
  await postUserApi('/api/user/watched', { action, item });
}

export async function apiWatchlist(
  action: 'add' | 'remove' | 'reorder',
  itemOrItems: any
) {
  if (action === 'reorder') {
    await postUserApi('/api/user/watchlist', { action, items: itemOrItems });
    return;
  }
  await postUserApi('/api/user/watchlist', { action, item: itemOrItems });
}

export async function apiCurrentlyWatching(action: 'add' | 'remove', item: any) {
  await postUserApi('/api/user/watching', { action, item });
}

export async function apiUpcomingPlan(action: 'add' | 'remove', item: any) {
  await postUserApi('/api/user/upcoming', { action, item });
}

export async function apiSearchHistory(action: 'add' | 'remove' | 'clear', query?: string) {
  await postUserApi('/api/user/search-history', { action, query });
}

export async function apiSaveSettings(feedSettings: any) {
  await postUserApi('/api/user/settings', { feedSettings }, 'PUT');
}
