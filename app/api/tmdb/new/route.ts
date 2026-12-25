import { NextRequest } from 'next/server';
import {
  getServerNewReleases,
  NewCategory,
  tmdbErrorResponse,
} from '@/lib/tmdb-server';

export async function GET(request: NextRequest) {
  try {
    const rawCategory = request.nextUrl.searchParams.get('category') || 'all';
    const category: NewCategory = ['all', 'movies', 'shows', 'upcoming'].includes(rawCategory)
      ? (rawCategory as NewCategory)
      : 'all';

    const parsedPage = Number(request.nextUrl.searchParams.get('page') || '1');
    const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;

    const data = await getServerNewReleases(category, page);
    return Response.json(data);
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
