import { NextRequest } from 'next/server';
import { getServerTMDBClient, tmdbErrorResponse } from '@/lib/tmdb-server';
import { getServerWatchedKeys } from '@/lib/user-data-server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const parsedPage = Number(request.nextUrl.searchParams.get('page') || '1');
    const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;

    const [client, watchedKeys] = [getServerTMDBClient(), await getServerWatchedKeys()];
    const rawResults = await client.getTrendingMovies(page);
    const results = rawResults.filter((movie) => !watchedKeys.has(`movie-${movie.id}`));
    return Response.json({ results, page });
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
