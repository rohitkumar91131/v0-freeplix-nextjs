import { NextRequest } from 'next/server';
import { getServerTMDBClient, tmdbErrorResponse } from '@/lib/tmdb-server';

export async function GET(request: NextRequest) {
  try {
    const pageParam = Number(request.nextUrl.searchParams.get('page') || '1');

    const page = Math.floor(Math.random() * pageParam) + 1;

    const client = getServerTMDBClient();
    const results = await client.getPopularTVShows(page);

    return Response.json({ results, page });
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
