import { NextRequest } from 'next/server';
import { getServerTMDBClient, tmdbErrorResponse } from '@/lib/tmdb-server';
import { TMDBMovie, TMDBTVShow } from '@/lib/tmdb';

export type NewCategory = 'all' | 'movies' | 'shows' | 'upcoming';

export type NewReleaseItem =
  | (TMDBMovie & { media_type: 'movie'; badge: string })
  | (TMDBTVShow & { media_type: 'tv'; badge: string });

function interleave<T>(first: T[], second: T[]): T[] {
  const merged: T[] = [];
  const maxLen = Math.max(first.length, second.length);
  for (let i = 0; i < maxLen; i++) {
    if (i < first.length) merged.push(first[i]);
    if (i < second.length) merged.push(second[i]);
  }
  return merged;
}

export async function GET(request: NextRequest) {
  try {
    const rawCategory = request.nextUrl.searchParams.get('category') || 'all';
    const category: NewCategory = ['all', 'movies', 'shows', 'upcoming'].includes(rawCategory)
      ? (rawCategory as NewCategory)
      : 'all';

    const parsedPage = Number(request.nextUrl.searchParams.get('page') || '1');
    const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;

    const client = getServerTMDBClient();

    if (category === 'movies') {
      const data = await client.getNowPlayingMovies(page);
      const results: NewReleaseItem[] = (data.results ?? []).map((movie) => ({
        ...movie,
        media_type: 'movie',
        badge: 'New Movie',
      }));
      return Response.json({
        results,
        page,
        hasMore: page < (data.total_pages ?? 1),
      });
    }

    if (category === 'shows') {
      const data = await client.getOnTheAirTVShows(page);
      const results: NewReleaseItem[] = (data.results ?? []).map((show) => ({
        ...show,
        media_type: 'tv',
        badge: 'On Air',
      }));
      return Response.json({
        results,
        page,
        hasMore: page < (data.total_pages ?? 1),
      });
    }

    if (category === 'upcoming') {
      const data = await client.getUpcomingMovies(page);
      const results: NewReleaseItem[] = (data.results ?? []).map((movie) => ({
        ...movie,
        media_type: 'movie',
        badge: 'Upcoming',
      }));
      return Response.json({
        results,
        page,
        hasMore: page < (data.total_pages ?? 1),
      });
    }

    // category === 'all': fresh movies (now playing) + currently airing TV shows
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

    return Response.json({
      results,
      page,
      hasMore: page < maxPages,
    });
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
