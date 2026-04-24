'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { getTMDBClient, initializeTMDBClient, TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { useAppStore } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';

export default function PlayerPage() {
  const router = useRouter();
  const params = useParams() as { type: 'movie' | 'tv'; id: string };
  const searchParams = useSearchParams();
  const { apiKey } = useAppStore();
  const [item, setItem] = useState<TMDBMovie | TMDBTVShow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);

  const season = searchParams.get('season');
  const episode = searchParams.get('episode');

  useEffect(() => {
    if (!apiKey) {
      router.push('/setup');
      return;
    }

    const loadDetails = async () => {
      try {
        setLoading(true);
        let client = getTMDBClient();
        if (!client) {
          client = initializeTMDBClient(apiKey);
        }

        if (!client) {
          setError('Failed to initialize player');
          return;
        }

        const data =
          params.type === 'movie'
            ? await client.getMovieDetails(parseInt(params.id))
            : await client.getTVShowDetails(parseInt(params.id));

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
  }, [apiKey, params?.id, params?.type, router]);

  if (!apiKey) return null;

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="text-white text-center">
          <p className="text-lg mb-4">Loading player...</p>
        </div>
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-500 text-lg mb-4">{error || 'Video not found'}</p>
          <Link href={`/detail/${params.type}/${params.id}`}>
            <Button variant="outline">Back to Details</Button>
          </Link>
        </div>
      </div>
    );
  }

  const title = 'title' in item ? item.title : item.name;
  const displayTitle =
    params.type === 'tv' && season && episode
      ? `${title} - Season ${season} Episode ${episode}`
      : title;

  return (
    <div className="min-h-screen bg-black flex flex-col">
      {/* Player Header - Top Bar */}
      <div className="flex items-center justify-between p-4 bg-black/50 backdrop-blur-sm border-b border-gray-800">
        <Link href={`/detail/${params.type}/${params.id}`}>
          <Button
            variant="ghost"
            size="sm"
            className="gap-2 text-white hover:bg-white/20"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Button>
        </Link>
        <h2 className="text-white text-lg font-semibold flex-1 ml-4 truncate line-clamp-1">
          {displayTitle}
        </h2>
      </div>

      {/* Video Player Container */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-6xl space-y-6">
          {/* Video Player Mock */}
          <div className="w-full bg-gradient-to-b from-gray-800 to-gray-900 rounded-lg overflow-hidden shadow-2xl">
            <div className="aspect-video bg-gray-900 flex items-center justify-center relative group">
              {/* Mock video player */}
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-purple-900 to-blue-900">
                <button
                  onClick={() => setIsPlaying(!isPlaying)}
                  className="group/btn relative"
                >
                  <div className="absolute inset-0 bg-white/20 rounded-full blur-xl group-hover/btn:bg-white/30 transition-all" />
                  <div className="relative w-24 h-24 bg-white/30 rounded-full flex items-center justify-center hover:bg-white/40 transition-all">
                    <div className="text-white text-5xl">
                      {isPlaying ? '❚❚' : '▶'}
                    </div>
                  </div>
                </button>
              </div>

              {/* Player controls */}
              <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black to-transparent p-6">
                <div className="space-y-3">
                  {/* Progress bar */}
                  <div className="w-full bg-white/20 rounded-full h-1 hover:h-2 transition-all cursor-pointer group">
                    <div className="bg-red-600 h-full w-1/3 rounded-full" />
                  </div>
                  <div className="flex items-center justify-between text-white text-sm">
                    <span>24:35</span>
                    <span>1:23:00</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Player info */}
            <div className="bg-gray-900 p-6 border-t border-gray-800">
              <h2 className="text-2xl font-bold text-white mb-2">{displayTitle}</h2>
              <p className="text-gray-400 text-sm mb-4">
                {params.type === 'movie' ? 'Movie' : 'TV Show'} • {isPlaying ? 'Now Playing' : 'Ready to Play'}
              </p>
              <div className="flex gap-3">
                <Button
                  onClick={() => setIsPlaying(!isPlaying)}
                  className="bg-red-600 hover:bg-red-700"
                >
                  {isPlaying ? 'Pause' : 'Resume Playing'}
                </Button>
              </div>
            </div>
          </div>

          {/* Video Description */}
          <div className="text-white space-y-4">
            <div>
              <h3 className="text-lg font-semibold mb-2">About</h3>
              <p className="text-gray-300">{item.overview}</p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-gray-700">
              <div>
                <p className="text-gray-400 text-sm">Rating</p>
                <p className="text-white font-semibold">★ {item.vote_average.toFixed(1)}/10</p>
              </div>
              {params.type === 'movie' && 'runtime' in item && item.runtime && (
                <div>
                  <p className="text-gray-400 text-sm">Duration</p>
                  <p className="text-white font-semibold">{item.runtime} min</p>
                </div>
              )}
              {params.type === 'tv' && 'number_of_seasons' in item && (
                <div>
                  <p className="text-gray-400 text-sm">Seasons</p>
                  <p className="text-white font-semibold">{item.number_of_seasons}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
