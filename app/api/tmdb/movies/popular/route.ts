import { NextRequest } from 'next/server';
import { getServerPopularMovies, tmdbErrorResponse } from '@/lib/tmdb-server';
import { getServerWatchedKeys } from '@/lib/user-data-server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const parsedPage = Number(request.nextUrl.searchParams.get('page') || '1');
    const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;

    const watchedKeys = await getServerWatchedKeys();
    const data = await getServerPopularMovies(page, watchedKeys);

    return Response.json(data);
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
