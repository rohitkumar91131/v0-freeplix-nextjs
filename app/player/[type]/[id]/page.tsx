'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { SkeletonPlayer } from '@/components/skeletons';
import { setWatchPosition } from '@/lib/cookies';
import { fetchMovieDetails, fetchTVShowDetails } from '@/lib/api';
import PlayerCinematicAtmosphere, { CinematicDynamics } from '@/components/player-cinematic-atmosphere';

const DEFAULT_DYNAMICS: CinematicDynamics = {
  palette: {
    deep: 'rgba(12, 17, 30, 1)',
    accent: 'rgba(30, 67, 120, 1)',
    highlight: 'rgba(106, 181, 255, 1)',
    shadow: 'rgba(10, 6, 18, 1)',
    ambient: 'rgba(46, 64, 104, 1)',
  },
  audio: {
    bass: 0.12,
    loudness: 0.1,
    quiet: 0.72,
    peak: 0,
    energy: 0.14,
  },
  quality: 1,
};

const RGBA_COLOR_PATTERN = /rgba?\(([^)]+)\)/i;

function withAlpha(color: string, alpha: number) {
  const match = color.match(RGBA_COLOR_PATTERN);
  if (!match) return color;

  const channels = match[1].split(',').map((channel) => channel.trim());
  if (channels.length < 3) return color;

  return `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${Math.max(0, Math.min(alpha, 1))})`;
}

export default function PlayerPage() {
  const params = useParams() as { type: 'movie' | 'tv'; id: string };
  const searchParams = useSearchParams();
  const [item, setItem] = useState<TMDBMovie | TMDBTVShow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dynamics, setDynamics] = useState<CinematicDynamics>(DEFAULT_DYNAMICS);

  const playerContainerRef = useRef<HTMLDivElement>(null);

  const season = searchParams.get('season');
  const episode = searchParams.get('episode');

  useEffect(() => {
    if (season && episode && params?.type === 'tv') {
      setWatchPosition(parseInt(params.id), {
        season: parseInt(season),
        episode: parseInt(episode),
      });
    }
  }, [season, episode, params?.id, params?.type]);

  useEffect(() => {
    const loadDetails = async () => {
      try {
        setLoading(true);
        const data =
          params.type === 'movie'
            ? await fetchMovieDetails(parseInt(params.id))
            : await fetchTVShowDetails(parseInt(params.id));

        setItem(data);
        setError('');
      } catch (err: any) {
        console.error('[v0] Player error:', err.message);
        setError('Failed to load video. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    loadDetails();
  }, [params?.id, params?.type]);

  const title = item ? ('title' in item ? item.title : item.name) : '';

  const displayTitle =
    params.type === 'tv' && season && episode
      ? `${title} - Season ${season} Episode ${episode}`
      : title;

  const playerUrl = useMemo(() => {
    if (params.type === 'movie') {
      return `https://www.vidking.net/embed/movie/${params.id}?autoPlay=true&episodeSelector=true`;
    }

    const seasonNum = season || '1';
    const episodeNum = episode || '1';
    return `https://www.vidking.net/embed/tv/${params.id}/${seasonNum}/${episodeNum}?autoPlay=true&episodeSelector=true&nextEpisode=true`;
  }, [episode, params.id, params.type, season]);

  if (loading) {
    return <SkeletonPlayer />;
  }

  if (error || !item) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-500 text-lg mb-4">{error || 'Video not found'}</p>
          <Button asChild variant="outline">
            <Link href={`/detail/${params.type}/${params.id}`}>Back to Details</Link>
          </Button>
        </div>
      </div>
    );
  }

  const energy = dynamics.audio.energy;
  const peak = dynamics.audio.peak;

  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-black text-white">
      <PlayerCinematicAtmosphere
        item={item}
        playerRef={playerContainerRef}
        onDynamicsChange={setDynamics}
      />

      <div
        className="relative z-20 flex items-center justify-between px-4 py-4 border-b backdrop-blur-xl"
        style={{
          borderColor: withAlpha(dynamics.palette.accent, 0.26),
          background: `linear-gradient(120deg, ${withAlpha(dynamics.palette.shadow, 0.56)}, ${withAlpha(dynamics.palette.deep, 0.48)})`,
        }}
      >
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="gap-2 text-white/95 hover:bg-white/15"
        >
          <Link href={`/detail/${params.type}/${params.id}`}>
            <ArrowLeft className="w-4 h-4" />
            Back
          </Link>
        </Button>
        <h2 className="text-white text-lg font-semibold flex-1 ml-4 truncate line-clamp-1">
          {displayTitle}
        </h2>
      </div>

      <main className="relative z-20 flex-1 px-4 py-8 md:py-10">
        <div className="mx-auto w-full max-w-6xl space-y-7">
          <div
            ref={playerContainerRef}
            className="relative overflow-hidden rounded-2xl border"
            style={{
              borderColor: withAlpha(dynamics.palette.highlight, 0.22 + peak * 0.22),
              boxShadow: `0 26px 64px rgba(0, 0, 0, 0.62), 0 0 ${72 + energy * 92}px ${withAlpha(dynamics.palette.accent, 0.18 + energy * 0.2)}, 0 0 ${132 + peak * 180}px ${withAlpha(dynamics.palette.highlight, 0.09 + peak * 0.16)}`,
              background: `linear-gradient(140deg, ${withAlpha(dynamics.palette.shadow, 0.65)}, ${withAlpha(dynamics.palette.deep, 0.65)})`,
            }}
          >
            <iframe
              src={playerUrl}
              width="100%"
              height="600"
              frameBorder="0"
              allowFullScreen
              className="w-full rounded-2xl"
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>

          <div
            className="rounded-2xl border p-5 md:p-6 space-y-5"
            style={{
              borderColor: withAlpha(dynamics.palette.ambient, 0.22),
              background: `linear-gradient(160deg, ${withAlpha(dynamics.palette.deep, 0.44)} 0%, rgba(4, 7, 16, 0.72) 100%)`,
              boxShadow: `0 14px 38px rgba(0, 0, 0, 0.35)`,
            }}
          >
            <div>
              <h3 className="text-lg font-semibold mb-2">About</h3>
              <p className="text-white/80 leading-relaxed">{item.overview}</p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-white/15">
              <div>
                <p className="text-white/60 text-sm">Rating</p>
                <p className="text-white font-semibold">★ {item.vote_average.toFixed(1)}/10</p>
              </div>
              {params.type === 'movie' && 'runtime' in item && item.runtime && (
                <div>
                  <p className="text-white/60 text-sm">Duration</p>
                  <p className="text-white font-semibold">{item.runtime} min</p>
                </div>
              )}
              {params.type === 'tv' && 'number_of_seasons' in item && (
                <div>
                  <p className="text-white/60 text-sm">Seasons</p>
                  <p className="text-white font-semibold">{item.number_of_seasons}</p>
                </div>
              )}
              <div>
                <p className="text-white/60 text-sm">Atmosphere</p>
                <p className="text-white font-semibold">
                  {energy > 0.52 ? 'Intense' : energy > 0.3 ? 'Cinematic' : 'Calm'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
