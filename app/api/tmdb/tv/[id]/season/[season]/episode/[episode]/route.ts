import { NextRequest } from 'next/server';
import { getServerTMDBClient, tmdbErrorResponse } from '@/lib/tmdb-server';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; season: string; episode: string }> }
) {
  try {
    const { id, season, episode } = await params;
    const tvId = Number(id);
    const seasonNum = Number(season);
    const episodeNum = Number(episode);

    if (!Number.isFinite(tvId) || !Number.isFinite(seasonNum) || !Number.isFinite(episodeNum)) {
      return Response.json({ error: 'Invalid episode parameters' }, { status: 400 });
    }

    const client = getServerTMDBClient();
    const data = await client.getEpisodeDetails(tvId, seasonNum, episodeNum);
    return Response.json(data);
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
