import { NextRequest } from 'next/server';
import { getServerTMDBClient, tmdbErrorResponse } from '@/lib/tmdb-server';

export async function GET(request: NextRequest) {
  try {
    const page = Number(request.nextUrl.searchParams.get('page') || '1');
    const client = getServerTMDBClient();
    const results = await client.getTrendingTVShows(page);
    return Response.json({ results, page });
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
