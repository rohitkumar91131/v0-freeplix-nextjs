import { NextRequest } from 'next/server';
import {
  getServerNewReleases,
  NewCategory,
  tmdbErrorResponse,
} from '@/lib/tmdb-server';
import { getServerWatchedKeys } from '@/lib/user-data-server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const rawCategory = request.nextUrl.searchParams.get('category') || 'all';
    const category: NewCategory = ['all', 'movies', 'shows', 'airing-today', 'upcoming'].includes(rawCategory)
      ? (rawCategory as NewCategory)
      : 'all';

    const parsedPage = Number(request.nextUrl.searchParams.get('page') || '1');
    const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;

    const watchedKeys = await getServerWatchedKeys();
    const data = await getServerNewReleases(category, page, watchedKeys);
    return Response.json(data);
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
