'use client';

import { useState, useEffect } from 'react';
import { getTMDBClient } from '@/lib/tmdb';
import { Button } from '@/components/ui/button';
import { Play } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface Episode {
  episode_number: number;
  name: string;
  overview: string;
  still_path: string | null;
  air_date: string;
}

interface Season {
  season_number: number;
  name: string;
  episode_count: number;
  poster_path: string | null;
}

interface SeasonSelectorProps {
  tvId: number;
  seasons?: Season[];
}

export default function SeasonSelector({ tvId, seasons = [] }: SeasonSelectorProps) {
  const router = useRouter();
  const [selectedSeason, setSelectedSeason] = useState(1);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadEpisodes = async () => {
      try {
        setLoading(true);
        setError('');
        const client = getTMDBClient();
        if (!client) return;

        const seasonData = await client.getSeasonDetails(tvId, selectedSeason);
        setEpisodes(seasonData.episodes || []);
      } catch (err) {
        console.error('[v0] Error loading episodes:', err);
        setError('Failed to load episodes');
      } finally {
        setLoading(false);
      }
    };

    loadEpisodes();
  }, [tvId, selectedSeason]);

  const handlePlayEpisode = (seasonNum: number, episodeNum: number) => {
    router.push(`/player/tv/${tvId}?season=${seasonNum}&episode=${episodeNum}`);
  };

  return (
    <div className="w-full">
      {/* Season Selector */}
      <div className="mb-8">
        <h3 className="text-lg font-semibold mb-4">Select Season</h3>
        <div className="flex flex-wrap gap-2">
          {seasons.map((season) => (
            <Button
              key={season.season_number}
              onClick={() => setSelectedSeason(season.season_number)}
              variant={selectedSeason === season.season_number ? 'default' : 'outline'}
              className="whitespace-nowrap"
            >
              {season.name || `Season ${season.season_number}`}
            </Button>
          ))}
        </div>
      </div>

      {/* Episodes List */}
      <div>
        <h3 className="text-lg font-semibold mb-4">Episodes</h3>
        {loading && <div className="text-center py-8">Loading episodes...</div>}
        {error && <div className="text-red-500 text-center py-8">{error}</div>}
        
        {!loading && !error && episodes.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            No episodes available
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {episodes.map((episode) => (
            <div
              key={episode.episode_number}
              className="border rounded-lg overflow-hidden bg-card hover:bg-card/80 transition"
            >
              {episode.still_path && (
                <img
                  src={`https://image.tmdb.org/t/p/w500${episode.still_path}`}
                  alt={episode.name}
                  className="w-full h-40 object-cover"
                />
              )}
              <div className="p-4">
                <h4 className="font-semibold mb-2">
                  Episode {episode.episode_number}: {episode.name}
                </h4>
                <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                  {episode.overview || 'No description available'}
                </p>
                {episode.air_date && (
                  <p className="text-xs text-muted-foreground mb-3">
                    Aired: {new Date(episode.air_date).toLocaleDateString()}
                  </p>
                )}
                <Button
                  onClick={() =>
                    handlePlayEpisode(selectedSeason, episode.episode_number)
                  }
                  className="w-full gap-2"
                  size="sm"
                >
                  <Play className="w-4 h-4" />
                  Play Episode
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
