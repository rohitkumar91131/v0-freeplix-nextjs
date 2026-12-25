import { NextRequest } from 'next/server';
import { getServerTMDBClient, tmdbErrorResponse } from '@/lib/tmdb-server';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const collectionId = Number(id);
    if (!Number.isFinite(collectionId) || collectionId <= 0) {
      return Response.json({ error: 'Invalid collection ID' }, { status: 400 });
    }
    const client = getServerTMDBClient();
    const data = await client.getCollectionDetails(collectionId);
    return Response.json(data);
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
