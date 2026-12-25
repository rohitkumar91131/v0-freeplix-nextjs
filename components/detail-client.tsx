'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import type { TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Heart, Play, ArrowLeft, CheckCircle, Bookmark, Clapperboard, Sparkles } from 'lucide-react';
import Header from '@/components/header';
import SeasonSelector from '@/components/season-selector';
import { getWatchPosition } from '@/lib/cookies';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { applyBrowserMetadata } from '@/lib/browser-metadata';
import { ENABLE_AI_FEATURES } from '@/lib/features';
import LazyPosterImage from '@/components/lazy-poster-image';

const DETAIL_AI_DISPLAY_COUNT = 10;
const DETAIL_AI_REQUEST_COUNT = 12;

type AISimilarItem = (TMDBMovie | TMDBTVShow) & {
  media_type?: 'movie' | 'tv';
  isFallback?: boolean;
};

interface DetailClientProps {
  item: TMDBMovie | TMDBTVShow;
  type: 'movie' | 'tv';
  id: string;
}

export default function DetailClient({ item, type, id }: DetailClientProps) {
  const router = useRouter();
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

  const [isTrailerOpen, setIsTrailerOpen] = useState(false);
  const [watchPosition, setWatchPositionState] = useState<{ season: number; episode: number } | null>(null);
  const [aiSimilarLoading, setAiSimilarLoading] = useState(false);
  const [aiSimilarError, setAiSimilarError] = useState('');
  const [aiSimilarMovies, setAiSimilarMovies] = useState<AISimilarItem[]>([]);
  const aiRecommendationsRef = useRef<HTMLDivElement | null>(null);

  const isFav = useMemo(
    () => favorites.some((f) => f.id === item.id && f.type === type),
    [favorites, item.id, type]
  );
  const isWatched = useMemo(
    () => alreadyWatched.some((w) => w.id === item.id && w.type === type),
    [alreadyWatched, item.id, type]
  );
  const isInList = useMemo(
    () => watchlist.some((w) => w.id === item.id && w.type === type),
    [watchlist, item.id, type]
  );

  const title = 'title' in item ? item.title : item.name;
  const backdropUrl = getTMDBImageUrl(item.backdrop_path, 'w780');
  const posterUrl = getTMDBImageUrl(item.poster_path, 'w342');
  const releaseYear = ('release_date' in item ? item.release_date : item.first_air_date)?.slice(0, 4);

  const trailer =
    item.videos?.results?.find(
      (video) =>
        video.site === 'YouTube' &&
        (video.type === 'Trailer' || video.type === 'Teaser') &&
        (video.official || video.type === 'Trailer')
    ) || item.videos?.results?.find((video) => video.site === 'YouTube');
  const trailerUrl = trailer ? `https://www.youtube.com/embed/${trailer.key}?autoplay=1&rel=0` : null;

  useEffect(() => {
    const position = getWatchPosition(item.id);
    if (position) setWatchPositionState(position);
  }, [item.id]);

  useEffect(() => {
    applyBrowserMetadata({
      title,
      emoji: type === 'movie' ? '🎬' : '📺',
    });
  }, [title, type]);

  const handleFavoriteClick = () => {
    const date = 'release_date' in item ? item.release_date : item.first_air_date;
    if (isFav) {
      removeFavorite(item.id, type);
    } else {
      addFavorite({
        id: item.id,
        type,
        title,
        poster_path: item.poster_path,
        overview: item.overview,
        vote_average: item.vote_average,
        date,
      });
    }
  };

  const handlePlayClick = () => {
    addToWatchHistory({
      id: item.id,
      type,
      title,
      poster_path: item.poster_path,
      watchedAt: Date.now(),
    });
    router.push(`/player/${type}/${id}`);
  };

  const scrollToAIRecommendations = () => {
    requestAnimationFrame(() => {
      aiRecommendationsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleRecommendSimilarByAI = async () => {
    if (aiSimilarLoading) return;
    const seedTitle = title;
    const seedOverview = item.overview?.trim() || '';
    const mediaLabel = type === 'tv' ? 'TV shows' : 'movies';
    const personalizedTitles = [
      ...watchHistory.map((entry) => entry.title),
      ...favorites.map((entry) => entry.title),
      ...watchlist.map((entry) => entry.title),
    ].filter(Boolean);
    const excludeTitles = Array.from(
      new Set([...alreadyWatched.map((entry) => entry.title), seedTitle].filter(Boolean))
    );

    setAiSimilarLoading(true);
    setAiSimilarError('');

    try {
      const res = await fetch('/api/ai/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            {
              role: 'user',
              content: `Recommend at least ${DETAIL_AI_REQUEST_COUNT} similar ${mediaLabel} for "${seedTitle}". Final picks must be fresh and unseen for me. Focus on tone, story style, and emotional vibe. Context: ${seedOverview}`,
            },
          ],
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

      const watchedSet = new Set(excludeTitles.map((entry) => entry.toLowerCase()));
      const recommendations = Array.isArray(data?.movies)
        ? data.movies
            .filter((entry: TMDBMovie | TMDBTVShow) => {
              const recommendationTitle = ('title' in entry ? entry.title : entry.name).trim().toLowerCase();
              return !watchedSet.has(recommendationTitle);
            })
            .slice(0, DETAIL_AI_DISPLAY_COUNT)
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
    return movie.media_type === 'tv' ? 'tv' : 'movie';
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="w-full">
        {backdropUrl && (
          <div className="relative h-[400px] w-full overflow-hidden">
            <Image src={backdropUrl} alt={title} fill className="object-cover" priority />
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-background" />
          </div>
        )}

        <div className={`container mx-auto px-4 ${backdropUrl ? '-mt-32' : 'pt-8'} relative z-10 pb-8`}>
          <Button asChild variant="ghost" size="sm" className="mb-6 gap-2">
            <Link href="/">
              <ArrowLeft className="w-4 h-4" /> Back
            </Link>
          </Button>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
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

            <div className="md:col-span-3 space-y-6">
              <div>
                <h1 className="text-3xl sm:text-4xl font-bold mb-2">{title}</h1>
                <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                  {releaseYear && <span>{releaseYear}</span>}
                  <span>★ {item.vote_average.toFixed(1)}/10</span>
                  {'runtime' in item && item.runtime && <span>{item.runtime} min</span>}
                  {'number_of_seasons' in item && item.number_of_seasons && (
                    <span>{item.number_of_seasons} Seasons</span>
                  )}
                </div>
                {item.genres && item.genres.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {item.genres.map((genre) => (
                      <Badge key={genre.id} variant="secondary">
                        {genre.name}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  size="lg"
                  onClick={handlePlayClick}
                  className="gap-2 bg-gradient-to-r from-red-600 to-pink-600 hover:from-red-700 hover:to-pink-700 text-white font-bold text-lg px-8 rounded-lg shadow-lg hover:shadow-2xl transition-all duration-300 hover:scale-105"
                >
                  <Play className="w-6 h-6 fill-white" />
                  {type === 'tv' && watchPosition
                    ? `Resume from Season ${watchPosition.season}`
                    : 'Play Now'}
                </Button>
                <Button size="lg" variant="outline" onClick={handleFavoriteClick} className="gap-2">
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
                    if (isWatched) {
                      removeFromAlreadyWatched(item.id, type);
                    } else {
                      addToAlreadyWatched({
                        id: item.id,
                        type,
                        title,
                        poster_path: item.poster_path,
                        addedAt: Date.now(),
                      });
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
                    if (isInList) {
                      removeFromWatchlist(item.id, type);
                    } else {
                      addToWatchlist({
                        id: item.id,
                        type,
                        title,
                        poster_path: item.poster_path,
                        addedAt: Date.now(),
                      });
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
                    ) : (
                      'Recommend Similar by AI'
                    )}
                  </Button>
                )}
              </div>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Overview</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground leading-relaxed">{item.overview}</p>
                </CardContent>
              </Card>

              {'number_of_seasons' in item && item.number_of_seasons && item.number_of_seasons > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Seasons &amp; Episodes</CardTitle>
                  </CardHeader>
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
                  <CardHeader>
                    <CardTitle className="text-lg">Cast</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                      {item.credits.cast.slice(0, 12).map((actor) => (
                        <Link
                          key={actor.id}
                          href={`/person/${actor.id}`}
                          className="group block rounded-xl overflow-hidden border border-white/10 bg-white/[0.03] hover:border-blue-500/50 hover:bg-white/[0.06] transition-all duration-200 hover:-translate-y-1 text-center media-card-contain"
                        >
                          <div className="relative aspect-[2/3] w-full overflow-hidden bg-zinc-900">
                            <LazyPosterImage
                              posterPath={actor.profile_path}
                              alt={actor.name}
                              className="md:group-hover:scale-105 transition-transform duration-300"
                            />
                          </div>
                          <div className="p-2.5">
                            <p className="font-semibold text-xs sm:text-sm line-clamp-1 group-hover:text-blue-400 transition-colors">
                              {actor.name}
                            </p>
                            {actor.character && (
                              <p className="text-[11px] sm:text-xs text-muted-foreground line-clamp-1 mt-0.5">
                                {actor.character}
                              </p>
                            )}
                          </div>
                        </Link>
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
                      {aiSimilarError && <p className="text-sm text-red-500 mb-4">{aiSimilarError}</p>}
                      {!aiSimilarLoading && !aiSimilarError && aiSimilarMovies.length === 0 && (
                        <p className="text-sm text-muted-foreground">
                          Tap “Recommend Similar by AI” to load 10 similar picks.
                        </p>
                      )}
                      {!aiSimilarLoading && aiSimilarMovies.length > 0 && (
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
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
