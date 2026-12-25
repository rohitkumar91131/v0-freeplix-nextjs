'use client';

import { useEffect } from 'react';
import { setWatchPosition } from '@/lib/cookies';

interface PlayerPositionTrackerProps {
  id: number;
  type: 'movie' | 'tv';
  season?: string;
  episode?: string;
}

export default function PlayerPositionTracker({
  id,
  type,
  season,
  episode,
}: PlayerPositionTrackerProps) {
  useEffect(() => {
    if (type === 'tv' && season && episode) {
      const seasonNum = parseInt(season, 10);
      const episodeNum = parseInt(episode, 10);
      if (Number.isFinite(seasonNum) && Number.isFinite(episodeNum)) {
        setWatchPosition(id, { season: seasonNum, episode: episodeNum });
      }
    }
  }, [id, type, season, episode]);

  return null;
}
