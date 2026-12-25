import { NextRequest } from 'next/server';
import { getServerTMDBClient, tmdbErrorResponse } from '@/lib/tmdb-server';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const personId = Number(id);
    if (!Number.isFinite(personId) || personId <= 0) {
      return Response.json({ error: 'Invalid person ID' }, { status: 400 });
    }
    const client = getServerTMDBClient();
    const data = await client.getPersonDetails(personId);
    return Response.json(data);
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
