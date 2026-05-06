import { NextRequest } from 'next/server';
import { getServerTMDBClient, tmdbErrorResponse } from '@/lib/tmdb-server';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; season: string }> }
) {
  try {
    const { id, season } = await params;
    const client = getServerTMDBClient();
    const data = await client.getSeasonDetails(Number(id), Number(season));
    return Response.json(data);
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
