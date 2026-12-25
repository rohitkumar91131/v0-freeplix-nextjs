'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import { fetchMovieDetails, fetchTVShowDetails } from '@/lib/api';
import { useAppStore } from '@/lib/store';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Heart, Play, ArrowLeft, CheckCircle, Bookmark, Clapperboard, Sparkles } from 'lucide-react';
import Header from '@/components/header';
import SeasonSelector from '@/components/season-selector';
import { SkeletonDetail } from '@/components/skeletons';
import { getWatchPosition } from '@/lib/cookies';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { applyBrowserMetadata } from '@/lib/browser-metadata';
import { ENABLE_AI_FEATURES } from '@/lib/features';

const DETAIL_AI_DISPLAY_COUNT = 10;
const DETAIL_AI_REQUEST_COUNT = 12;

type AISimilarItem = (TMDBMovie | TMDBTVShow) & {
  media_type?: 'movie' | 'tv';
  isFallback?: boolean;
};

export default function DetailPage() {
  const router = useRouter();
  const params = useParams() as { type: 'movie' | 'tv'; id: string };
  const { isFavorite, isAlreadyWatched, isInWatchlist } = useAppStore();
  const {
    addFavorite,
    removeFavorite,
    addToWatchHistory,
    addToAlreadyWatched,
    removeFromAlreadyWatched,
    addToWatchlist,
    removeFromWatchlist,
    watchHistory,
    favorites,
    alreadyWatched,
    watchlist,
  } = useBackendActions();

  const [item, setItem] = useState<TMDBMovie | TMDBTVShow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isFav, setIsFav] = useState(false);
  const [isWatched, setIsWatched] = useState(false);
  const [isInList, setIsInList] = useState(false);
  const [isTrailerOpen, setIsTrailerOpen] = useState(false);
  const [watchPosition, setWatchPositionState] = useState<{ season: number; episode: number } | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [aiSimilarLoading, setAiSimilarLoading] = useState(false);
  const [aiSimilarError, setAiSimilarError] = useState('');
  const [aiSimilarMovies, setAiSimilarMovies] = useState<AISimilarItem[]>([]);
  const aiRecommendationsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setHydrated(true);
    const position = getWatchPosition(parseInt(params.id));
    if (position) setWatchPositionState(position);
  }, [params.id]);

  useEffect(() => {
    if (!hydrated) return;

    const loadDetails = async () => {
      try {
        setLoading(true);
        const data = params.type === 'movie'
          ? await fetchMovieDetails(parseInt(params.id))
          : await fetchTVShowDetails(parseInt(params.id));

        setItem(data);
        setIsFav(isFavorite(parseInt(params.id), params.type));
        setIsWatched(isAlreadyWatched(parseInt(params.id), params.type));
        setIsInList(isInWatchlist(parseInt(params.id), params.type));
        setError('');
      } catch (err: any) {
        console.error('[freeplix] Detail load error:', err.message);
        setError(err.message || 'Failed to load details. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    loadDetails();
  }, [params?.id, params?.type, hydrated, isFavorite, isAlreadyWatched, isInWatchlist]);

  useEffect(() => {
    if (!item) return;

    const title = 'title' in item ? item.title : item.name;
    applyBrowserMetadata({
      title,
      emoji: params.type === 'movie' ? '🎬' : '📺',
    });
  }, [item, params.type]);

  const handleFavoriteClick = () => {
    if (!item) return;
    const title = 'title' in item ? item.title : item.name;
    const date = 'release_date' in item ? item.release_date : item.first_air_date;
    if (isFav) {
      removeFavorite(item.id, params.type);
    } else {
      addFavorite({ id: item.id, type: params.type, title, poster_path: item.poster_path, overview: item.overview, vote_average: item.vote_average, date });
    }
    setIsFav(!isFav);
  };

  const handlePlayClick = () => {
    if (!item) return;
    const title = 'title' in item ? item.title : item.name;
    addToWatchHistory({ id: item.id, type: params.type, title, poster_path: item.poster_path, watchedAt: Date.now() });
    router.push(`/player/${params.type}/${params.id}`);
  };

  const scrollToAIRecommendations = () => {
    requestAnimationFrame(() => {
      aiRecommendationsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleRecommendSimilarByAI = async () => {
    if (!item || aiSimilarLoading) return;
    const seedTitle = 'title' in item ? item.title : item.name;
    const seedOverview = item.overview?.trim() || '';
    const mediaLabel = params.type === 'tv' ? 'TV shows' : 'movies';
    const personalizedTitles = [
      ...watchHistory.map((entry) => entry.title),
      ...favorites.map((entry) => entry.title),
      ...watchlist.map((entry) => entry.title),
    ].filter(Boolean);
    const excludeTitles = Array.from(
      new Set(
        [
          ...alreadyWatched.map((entry) => entry.title),
          seedTitle,
        ].filter(Boolean)
      )
    );

    setAiSimilarLoading(true);
    setAiSimilarError('');

    try {
      const res = await fetch('/api/ai/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{
            role: 'user',
            content: `Recommend at least ${DETAIL_AI_REQUEST_COUNT} similar ${mediaLabel} for "${seedTitle}". Final picks must be fresh and unseen for me. Focus on tone, story style, and emotional vibe. Context: ${seedOverview}`,
          }],
          selectedMovies: [seedTitle],
          availability: {},
          runtimeMinutes: null,
          watchParty: '',
          watchlist: personalizedTitles.slice(0, 20),
          excludeTitles,
          recommendationCount: DETAIL_AI_REQUEST_COUNT,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Failed to load AI recommendations');

      const watchedSet = new Set(excludeTitles.map((title) => title.toLowerCase()));
      const recommendations = Array.isArray(data?.movies)
        ? data.movies.filter((entry: TMDBMovie | TMDBTVShow) => {
          const recommendationTitle = ('title' in entry ? entry.title : entry.name).trim().toLowerCase();
          return !watchedSet.has(recommendationTitle);
        }).slice(0, DETAIL_AI_DISPLAY_COUNT)
        : [];
      setAiSimilarMovies(recommendations as AISimilarItem[]);
      scrollToAIRecommendations();
    } catch (err: any) {
      setAiSimilarError(err?.message || 'Failed to load AI recommendations');
      setAiSimilarMovies([]);
    } finally {
      setAiSimilarLoading(false);
    }
  };

  const getRecommendationType = (movie: AISimilarItem): 'movie' | 'tv' => {
    const mediaType = movie.media_type;
    return mediaType === 'tv' ? 'tv' : 'movie';
  };

  if (!hydrated || loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-8"><SkeletonDetail /></main>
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

  const title = 'title' in item ? item.title : item.name;
  const backdropUrl = getTMDBImageUrl(item.backdrop_path, 'w780');
  const posterUrl = getTMDBImageUrl(item.poster_path, 'w342');
  const releaseYear = ('release_date' in item ? item.release_date : item.first_air_date)?.slice(0, 4);
  const trailer = item.videos?.results?.find(
    (video) =>
      video.site === 'YouTube' &&
      (video.type === 'Trailer' || video.type === 'Teaser') &&
      (video.official || video.type === 'Trailer')
  ) || item.videos?.results?.find((video) => video.site === 'YouTube');
  const trailerUrl = trailer ? `https://www.youtube.com/embed/${trailer.key}?autoplay=1&rel=0` : null;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="w-full">
        {backdropUrl && (
          <div className="relative h-[400px] w-full overflow-hidden">
            <Image src={backdropUrl} alt={title} fill className="object-cover" />
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-background" />
          </div>
        )}

        <div className="container mx-auto px-4 -mt-32 relative z-10 pb-8">
          <Button asChild variant="ghost" size="sm" className="mb-6 gap-2">
            <Link href="/">
              <ArrowLeft className="w-4 h-4" /> Back
            </Link>
          </Button>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="md:col-span-1">
              {posterUrl ? (
                <Image src={posterUrl} alt={title} width={300} height={450} className="rounded-lg shadow-lg w-full h-auto" />
              ) : (
                <div className="rounded-lg bg-muted w-full aspect-[2/3] flex items-center justify-center">No Image</div>
              )}
            </div>

            <div className="md:col-span-3 space-y-6">
              <div>
                <h1 className="text-4xl font-bold mb-2">{title}</h1>
                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                  <span>{releaseYear}</span>
                  <span>★ {item.vote_average.toFixed(1)}/10</span>
                  {'runtime' in item && item.runtime && <span>{item.runtime} min</span>}
                  {'number_of_seasons' in item && item.number_of_seasons && <span>{item.number_of_seasons} Seasons</span>}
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
                <Button size="lg" variant="outline" onClick={handleFavoriteClick} className="gap-2">
                  <Heart className="w-5 h-5" fill={isFav ? 'currentColor' : 'none'} color={isFav ? '#ef4444' : 'currentColor'} />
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
                      addToAlreadyWatched({ id: item.id, type: params.type, title: t, poster_path: item.poster_path, addedAt: Date.now() });
                      setIsWatched(true);
                    }
                  }}
                  className={`gap-2 ${isWatched ? 'bg-green-600 hover:bg-green-700 text-white border-green-600' : ''}`}
                >
                  <CheckCircle className="w-5 h-5" />
                  {isWatched ? 'Already Watched' : 'Mark as Watched'}
                </Button>
                <Button
                  size="lg"
                  variant={isInList ? 'default' : 'outline'}
                  onClick={() => {
                    if (!item) return;
                    const t = 'title' in item ? item.title : item.name;
                    if (isInList) {
                      removeFromWatchlist(item.id, params.type);
                      setIsInList(false);
                    } else {
                      addToWatchlist({ id: item.id, type: params.type, title: t, poster_path: item.poster_path, addedAt: Date.now() });
                      setIsInList(true);
                    }
                  }}
                  className={`gap-2 ${isInList ? 'bg-purple-600 hover:bg-purple-700 text-white border-purple-600' : ''}`}
                >
                  <Bookmark className="w-5 h-5" />
                  {isInList ? 'In Watchlist' : 'Add to Watchlist'}
                </Button>
                {trailerUrl && (
                  <Button
                    size="lg"
                    variant="outline"
                    className="gap-2"
                    onClick={() => setIsTrailerOpen(true)}
                  >
                    <Clapperboard className="w-5 h-5" />
                    Watch Trailer
                  </Button>
                )}
                {ENABLE_AI_FEATURES && (
                  <Button
                    size="lg"
                    variant="outline"
                    className="gap-2"
                    onClick={handleRecommendSimilarByAI}
                    disabled={aiSimilarLoading}
                    aria-busy={aiSimilarLoading}
                  >
                    <Sparkles className="w-5 h-5" />
                    {aiSimilarLoading ? (
                      <span className="inline-flex items-center gap-1">
                        <span className="shimmer-text">Getting AI picks</span>
                        <span className="loading-dots shimmer-text" aria-hidden="true" />
                      </span>
                    ) : 'Recommend Similar by AI'}
                  </Button>
                )}
              </div>

              <Card>
                <CardHeader><CardTitle className="text-lg">Overview</CardTitle></CardHeader>
                <CardContent><p className="text-muted-foreground leading-relaxed">{item.overview}</p></CardContent>
              </Card>

              {'number_of_seasons' in item && item.number_of_seasons && item.number_of_seasons > 0 && (
                <Card>
                  <CardHeader><CardTitle className="text-lg">Seasons & Episodes</CardTitle></CardHeader>
                  <CardContent>
                    <SeasonSelector
                      tvId={item.id}
                      seasons={Array.from({ length: item.number_of_seasons }, (_, i) => ({
                        season_number: i + 1,
                        name: `Season ${i + 1}`,
                        episode_count: 0,
                        poster_path: null,
                      }))}
                    />
                  </CardContent>
                </Card>
              )}

              {item.credits && item.credits.cast.length > 0 && (
                <Card>
                  <CardHeader><CardTitle className="text-lg">Cast</CardTitle></CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      {item.credits.cast.slice(0, 8).map((actor) => (
                        <div key={actor.id} className="text-center">
                          {actor.profile_path && (
                            <Image
                              src={getTMDBImageUrl(actor.profile_path, 'w342') || ''}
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

              {ENABLE_AI_FEATURES && (
                <div ref={aiRecommendationsRef}>
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg flex items-center gap-2">
                        <Sparkles className="w-5 h-5" />
                        Similar Recommendations by AI
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      {aiSimilarError && (
                        <p className="text-sm text-red-500 mb-4">{aiSimilarError}</p>
                      )}

                      {aiSimilarLoading && (
                        <div className="space-y-3">
                          <p className="text-sm text-muted-foreground">
                            <span className="shimmer-text">Finding 10 similar recommendations</span>
                            <span className="loading-dots shimmer-text" aria-hidden="true" />
                          </p>
                          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                            {Array.from({ length: DETAIL_AI_DISPLAY_COUNT }).map((_, index) => (
                              <div
                                key={`ai-similar-shimmer-${index}`}
                                className="rounded-lg overflow-hidden border bg-muted/20 animate-pulse"
                              >
                                <div className="aspect-[2/3] bg-gradient-to-br from-muted/60 via-muted/30 to-muted/60" />
                                <div className="p-2 space-y-1.5">
                                  <div className="h-2.5 rounded bg-muted/60 w-11/12" />
                                  <div className="h-2.5 rounded bg-muted/60 w-3/4" />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {!aiSimilarLoading && !aiSimilarError && aiSimilarMovies.length === 0 && (
                        <p className="text-sm text-muted-foreground">Tap “Recommend Similar by AI” to load 10 similar picks.</p>
                      )}

                      {!aiSimilarLoading && aiSimilarMovies.length > 0 && (
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                          {aiSimilarMovies.map((movie) => {
                            const movieTitle = 'title' in movie ? movie.title : movie.name;
                            const moviePoster = getTMDBImageUrl(movie.poster_path, 'w342');
                            const recommendationType = getRecommendationType(movie);
                            const cardContent = (
                              <>
                                <div className="relative aspect-[2/3] bg-muted">
                                  {moviePoster ? (
                                    <Image
                                      src={moviePoster}
                                      alt={movieTitle}
                                      fill
                                      className="object-cover group-hover:scale-105 transition-transform duration-300"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center text-xs text-muted-foreground p-2 text-center">
                                      No Image
                                    </div>
                                  )}
                                </div>
                                <div className="p-2">
                                  <p className="text-xs font-medium line-clamp-2">{movieTitle}</p>
                                </div>
                              </>
                            );

                            if (movie.isFallback) {
                              return (
                                <div
                                  key={`ai-similar-${movie.id}`}
                                  className="group rounded-lg overflow-hidden border bg-muted/20"
                                >
                                  {cardContent}
                                </div>
                              );
                            }

                            return (
                              <Link
                                key={`ai-similar-${movie.id}`}
                                href={`/detail/${recommendationType}/${movie.id}`}
                                className="group rounded-lg overflow-hidden border bg-muted/20 hover:shadow-md transition-all"
                              >
                                {cardContent}
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
      <Dialog open={isTrailerOpen} onOpenChange={setIsTrailerOpen}>
        <DialogContent className="max-w-4xl p-2 sm:p-4">
          <DialogHeader className="px-2">
            <DialogTitle>{title} Trailer</DialogTitle>
          </DialogHeader>
          {trailerUrl && (
            <div className="w-full aspect-video overflow-hidden rounded-lg">
              <iframe
                src={trailerUrl}
                title={`${title} Trailer`}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
