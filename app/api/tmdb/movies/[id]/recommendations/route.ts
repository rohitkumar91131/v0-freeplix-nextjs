import { NextRequest } from 'next/server';
import { getServerTMDBClient, tmdbErrorResponse } from '@/lib/tmdb-server';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const page = Number(request.nextUrl.searchParams.get('page') || '1');
    const client = getServerTMDBClient();
    const results = await client.getMovieRecommendations(Number(id), page);
    return Response.json({ results, page });
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
