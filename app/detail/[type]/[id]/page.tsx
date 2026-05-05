'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { getTMDBClient, initializeTMDBClient, TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { useAppStore } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Heart, Play, ArrowLeft, CheckCircle } from 'lucide-react';
import Header from '@/components/header';
import SeasonSelector from '@/components/season-selector';
import { SkeletonDetail } from '@/components/skeletons';
import { getWatchPosition, setWatchPosition } from '@/lib/cookies';

export default function DetailPage() {
  const router = useRouter();
  const params = useParams() as { type: 'movie' | 'tv'; id: string };
  const { apiKey } = useAppStore();
  const { addFavorite, removeFavorite, isFavorite, addToWatchHistory, addToAlreadyWatched, removeFromAlreadyWatched, isAlreadyWatched } = useAppStore();
  const [item, setItem] = useState<TMDBMovie | TMDBTVShow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isFav, setIsFav] = useState(false);
  const [isWatched, setIsWatched] = useState(false);
  const [watchPosition, setWatchPositionState] = useState<{ season: number; episode: number } | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
    // Load watch position from cookies
    const position = getWatchPosition(parseInt(params.id));
    if (position) {
      setWatchPositionState(position);
    }
  }, [params.id]);

  useEffect(() => {
    // Wait for hydration before proceeding
    if (!hydrated) return;

    const envKey = process.env.NEXT_PUBLIC_TMDB_API_KEY;
    const activeKey = envKey || apiKey;

    if (!activeKey) {
      router.push('/setup');
      return;
    }

    const loadDetails = async () => {
      try {
        setLoading(true);
        
        // Initialize TMDB client if not already initialized
        let client = getTMDBClient();
        if (!client) {
          client = initializeTMDBClient(activeKey);
        }

        if (!client) {
          setError('Failed to initialize TMDB client.');
          return;
        }

        const data =
          params.type === 'movie'
            ? await client.getMovieDetails(parseInt(params.id))
            : await client.getTVShowDetails(parseInt(params.id));

        setItem(data);
        setIsFav(isFavorite(parseInt(params.id), params.type));
        setIsWatched(isAlreadyWatched(parseInt(params.id), params.type));
        setError('');
      } catch (err: any) {
        console.error('[v0] Detail load error:', err.message, err.response?.data);
        const errorMsg = err.response?.data?.status_message || 'Failed to load details. Please try again.';
        setError(errorMsg);
      } finally {
        setLoading(false);
      }
    };

    loadDetails();
    // Added 'hydrated' and removed 'isFavorite' to fix the skeleton bug and prevent infinite loops
  }, [apiKey, params?.id, params?.type, router, hydrated]);

  const handleFavoriteClick = () => {
    if (!item) return;

    const title = 'title' in item ? item.title : item.name;
    const date = 'release_date' in item ? item.release_date : item.first_air_date;

    if (isFav) {
      removeFavorite(item.id, params.type);
    } else {
      addFavorite({
        id: item.id,
        type: params.type,
        title,
        poster_path: item.poster_path,
        overview: item.overview,
        vote_average: item.vote_average,
        date,
      });
    }
    setIsFav(!isFav);
  };

  const handlePlayClick = () => {
    if (!item) return;
    const title = 'title' in item ? item.title : item.name;

    addToWatchHistory({
      id: item.id,
      type: params.type,
      title,
      poster_path: item.poster_path,
      watchedAt: Date.now(),
    });

    router.push(`/player/${params.type}/${params.id}`);
  };

  if (!hydrated || (!process.env.NEXT_PUBLIC_TMDB_API_KEY && !apiKey)) return null;

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-8">
          <SkeletonDetail />
        </main>
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-8">
          <div className="text-center text-red-600">{error || 'Item not found'}</div>
        </main>
      </div>
    );
  }

  let client = getTMDBClient();
  if (!client) {
    const activeKey = process.env.NEXT_PUBLIC_TMDB_API_KEY || apiKey;
    if (activeKey) client = initializeTMDBClient(activeKey);
  }
  
  const title = 'title' in item ? item.title : item.name;
  const backdropUrl = client?.getImageUrl(item.backdrop_path, 'w500');
  const posterUrl = client?.getImageUrl(item.poster_path, 'w342');
  const releaseYear = ('release_date' in item ? item.release_date : item.first_air_date)?.slice(0, 4);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="w-full">
        {/* Backdrop Image */}
        {backdropUrl && (
          <div className="relative h-[400px] w-full overflow-hidden">
            <Image
              src={backdropUrl}
              alt={title}
              fill
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-background" />
          </div>
        )}

        <div className="container mx-auto px-4 -mt-32 relative z-10 pb-8">
          <Link href="/">
            <Button variant="ghost" size="sm" className="mb-6 gap-2">
              <ArrowLeft className="w-4 h-4" />
              Back
            </Button>
          </Link>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            {/* Poster */}
            <div className="md:col-span-1">
              {posterUrl ? (
                <Image
                  src={posterUrl}
                  alt={title}
                  width={300}
                  height={450}
                  className="rounded-lg shadow-lg w-full h-auto"
                />
              ) : (
                <div className="rounded-lg bg-muted w-full aspect-[2/3] flex items-center justify-center">
                  No Image
                </div>
              )}
            </div>

            {/* Details */}
            <div className="md:col-span-3 space-y-6">
              <div>
                <h1 className="text-4xl font-bold mb-2">{title}</h1>
                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                  <span>{releaseYear}</span>
                  <span>★ {item.vote_average.toFixed(1)}/10</span>
                  {'runtime' in item && item.runtime && <span>{item.runtime} min</span>}
                  {'number_of_seasons' in item && item.number_of_seasons && (
                    <span>{item.number_of_seasons} Seasons</span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button 
                  size="lg" 
                  onClick={handlePlayClick} 
                  className="gap-2 bg-gradient-to-r from-red-600 to-pink-600 hover:from-red-700 hover:to-pink-700 text-white font-bold text-lg px-8 rounded-lg shadow-lg hover:shadow-2xl transition-all duration-300 hover:scale-105"
                >
                  <Play className="w-6 h-6 fill-white" />
                  {params.type === 'tv' && watchPosition ? `Resume from Season ${watchPosition.season}` : 'Play Now'}
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={handleFavoriteClick}
                  className="gap-2"
                >
                  <Heart
                    className="w-5 h-5"
                    fill={isFav ? 'currentColor' : 'none'}
                    color={isFav ? '#ef4444' : 'currentColor'}
                  />
                  {isFav ? 'Favorited' : 'Add to Favorites'}
                </Button>
                <Button
                  size="lg"
                  variant={isWatched ? 'default' : 'outline'}
                  onClick={() => {
                    if (!item) return;
                    const t = 'title' in item ? item.title : item.name;
                    if (isWatched) {
                      removeFromAlreadyWatched(item.id, params.type);
                      setIsWatched(false);
                    } else {
                      addToAlreadyWatched({
                        id: item.id,
                        type: params.type,
                        title: t,
                        poster_path: item.poster_path,
                        addedAt: Date.now(),
                      });
                      setIsWatched(true);
                    }
                  }}
                  className={`gap-2 ${isWatched ? 'bg-green-600 hover:bg-green-700 text-white border-green-600' : ''}`}
                >
                  <CheckCircle className="w-5 h-5" />
                  {isWatched ? 'Already Watched' : 'Mark as Watched'}
                </Button>
              </div>

              {/* Overview */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Overview</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground leading-relaxed">{item.overview}</p>
                </CardContent>
              </Card>

              {/* Seasons and Episodes (for TV shows) */}
              {'number_of_seasons' in item && item.number_of_seasons && item.number_of_seasons > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Seasons & Episodes</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <SeasonSelector 
                      tvId={item.id}
                      seasons={
                        // Create season objects from number_of_seasons
                        Array.from({ length: item.number_of_seasons }, (_, i) => ({
                          season_number: i + 1,
                          name: `Season ${i + 1}`,
                          episode_count: 0,
                          poster_path: null,
                        }))
                      }
                    />
                  </CardContent>
                </Card>
              )}

              {/* Cast */}
              {item.credits && item.credits.cast.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Cast</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      {item.credits.cast.slice(0, 8).map((actor) => (
                        <div key={actor.id} className="text-center">
                          {actor.profile_path && (
                            <Image
                              src={client?.getImageUrl(actor.profile_path, 'w342') || ''}
                              alt={actor.name}
                              width={150}
                              height={225}
                              className="rounded-lg w-full h-auto mb-2"
                            />
                          )}
                          <p className="font-semibold text-sm line-clamp-1">{actor.name}</p>
                          <p className="text-xs text-muted-foreground line-clamp-1">{actor.character}</p>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
