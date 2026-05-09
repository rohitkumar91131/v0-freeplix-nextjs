import { NextRequest } from 'next/server';
import { getServerTMDBClient, tmdbErrorResponse } from '@/lib/tmdb-server';

export async function GET(request: NextRequest) {
  try {
    const page = Math.floor(Math.random() * 500) + 1;
    const client = getServerTMDBClient();
    const results = await client.getPopularMovies(page);
    return Response.json({ results, page });
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
