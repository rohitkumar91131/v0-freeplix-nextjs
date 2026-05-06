import { NextRequest } from 'next/server';
import { getServerTMDBClient, tmdbErrorResponse } from '@/lib/tmdb-server';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const client = getServerTMDBClient();
    const data = await client.getTVShowDetails(Number(id));
    return Response.json(data);
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
