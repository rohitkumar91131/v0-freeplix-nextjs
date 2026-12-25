import { NextRequest } from 'next/server';
import { getServerTMDBClient, tmdbErrorResponse } from '@/lib/tmdb-server';

export async function GET(request: NextRequest) {
  try {
    const q = request.nextUrl.searchParams.get('q') || '';
    const type = (request.nextUrl.searchParams.get('type') || 'all') as 'movie' | 'tv' | 'all';
    const page = Number(request.nextUrl.searchParams.get('page') || '1');

    if (!q.trim()) {
      return Response.json({ movies: [], tvShows: [], people: [] });
    }

    const client = getServerTMDBClient();
    const results = await client.searchMulti(q, type, page);
    return Response.json(results);
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
