'use client';

import { useState, useEffect } from 'react';
import { fetchSeasonDetails } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Play, CheckCircle, Heart, Bookmark, Clock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';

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
  const { getEpisodeState, setEpisodeState } = useAppStore();
  const [selectedSeason, setSelectedSeason] = useState(1);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadEpisodes = async () => {
      try {
        setLoading(true);
        setError('');
        const seasonData = await fetchSeasonDetails(tvId, selectedSeason);
        setEpisodes(seasonData.episodes || []);
      } catch (err) {
        console.error('[SeasonSelector] Error loading episodes:', err);
        setError('Failed to load episodes');
      } finally {
        setLoading(false);
      }
    };

    loadEpisodes();
  }, [tvId, selectedSeason]);

  const handlePlayEpisode = (seasonNum: number, episodeNum: number) => {
    setEpisodeState(tvId, seasonNum, episodeNum, { watchedAt: Date.now() });
    router.push(`/player/tv/${tvId}?season=${seasonNum}&episode=${episodeNum}`);
  };

  const toggleEpisodeWatched = (seasonNum: number, episodeNum: number) => {
    const current = getEpisodeState(tvId, seasonNum, episodeNum);
    setEpisodeState(tvId, seasonNum, episodeNum, { watched: !current.watched });
  };

  const toggleEpisodeLiked = (seasonNum: number, episodeNum: number) => {
    const current = getEpisodeState(tvId, seasonNum, episodeNum);
    setEpisodeState(tvId, seasonNum, episodeNum, { liked: !current.liked });
  };

  const toggleEpisodeWatchlist = (seasonNum: number, episodeNum: number) => {
    const current = getEpisodeState(tvId, seasonNum, episodeNum);
    setEpisodeState(tvId, seasonNum, episodeNum, { inWatchlist: !current.inWatchlist });
  };

  return (
    <div className="w-full">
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

      <div>
        <h3 className="text-lg font-semibold mb-4">Episodes</h3>
        {loading && <div className="text-center py-8">Loading episodes...</div>}
        {error && <div className="text-red-500 text-center py-8">{error}</div>}

        {!loading && !error && episodes.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">No episodes available</div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {episodes.map((episode) => {
            const epState = getEpisodeState(tvId, selectedSeason, episode.episode_number);
            const isWatched = !!epState.watched;
            const isLiked = !!epState.liked;
            const isInWatchlist = !!epState.inWatchlist;
            const isInHistory = !!epState.watchedAt;

            return (
              <div
                key={episode.episode_number}
                className={`border rounded-lg overflow-hidden bg-card hover:bg-card/80 transition ${isWatched ? 'border-green-600/50' : ''}`}
              >
                {episode.still_path && (
                  <div className="relative">
                    <img
                      src={`https://image.tmdb.org/t/p/w500${episode.still_path}`}
                      alt={episode.name}
                      className="w-full h-40 object-cover"
                    />
                    {isWatched && (
                      <div className="absolute top-2 left-2 bg-green-600 text-white text-xs px-2 py-0.5 rounded-full font-semibold flex items-center gap-1">
                        <CheckCircle className="w-3 h-3" /> Watched
                      </div>
                    )}
                    {isInHistory && !isWatched && (
                      <div className="absolute top-2 left-2 bg-blue-600/80 text-white text-xs px-2 py-0.5 rounded-full font-semibold flex items-center gap-1">
                        <Clock className="w-3 h-3" /> In History
                      </div>
                    )}
                  </div>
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
                    onClick={() => handlePlayEpisode(selectedSeason, episode.episode_number)}
                    className="w-full gap-2 mb-2"
                    size="sm"
                  >
                    <Play className="w-4 h-4" />
                    Play Episode
                  </Button>
                  <div className="flex gap-2 mt-1">
                    <Button
                      size="sm"
                      variant={isWatched ? 'default' : 'outline'}
                      className={`flex-1 gap-1 text-xs ${isWatched ? 'bg-green-600 hover:bg-green-700 text-white border-green-600' : ''}`}
                      onClick={() => toggleEpisodeWatched(selectedSeason, episode.episode_number)}
                      title={isWatched ? 'Mark as unwatched' : 'Mark as watched'}
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      {isWatched ? 'Watched' : 'Watch'}
                    </Button>
                    <Button
                      size="sm"
                      variant={isLiked ? 'default' : 'outline'}
                      className={`flex-1 gap-1 text-xs ${isLiked ? 'bg-red-600 hover:bg-red-700 text-white border-red-600' : ''}`}
                      onClick={() => toggleEpisodeLiked(selectedSeason, episode.episode_number)}
                      title={isLiked ? 'Unlike' : 'Like'}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-white' : ''}`} />
                      {isLiked ? 'Liked' : 'Like'}
                    </Button>
                    <Button
                      size="sm"
                      variant={isInWatchlist ? 'default' : 'outline'}
                      className={`flex-1 gap-1 text-xs ${isInWatchlist ? 'bg-purple-600 hover:bg-purple-700 text-white border-purple-600' : ''}`}
                      onClick={() => toggleEpisodeWatchlist(selectedSeason, episode.episode_number)}
                      title={isInWatchlist ? 'Remove from watchlist' : 'Add to watchlist'}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      {isInWatchlist ? 'Listed' : 'List'}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
