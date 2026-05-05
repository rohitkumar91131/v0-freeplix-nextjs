'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '@/lib/store';
import { getCachedRecommendations, setCachedRecommendations, getCookie, setCookie } from '@/lib/cookies';
import { getTMDBClient, TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import Image from 'next/image';
import { Lightbulb, Heart, TrendingUp } from 'lucide-react';
import { useInfiniteScroll } from '@/lib/hooks/useInfiniteScroll';

interface Recommendation {
  id: number;
  title: string;
  type: 'movie' | 'tv';
  reason: string;
  source: 'ai' | 'personalized' | 'trending';
}

type AiRecommendation = Omit<Recommendation, 'source'>;

type RecommendedMedia = (TMDBMovie | TMDBTVShow) & {
  reason?: string;
}

type FilterType = 'all' | 'movies' | 'tv';

export function GroqRecommendations() {
  const { watchHistory, favorites, alreadyWatched, addFavorite, removeFavorite, isFavorite, feedSettings } = useAppStore();
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [mediaDetails, setMediaDetails] = useState<Map<string, RecommendedMedia>>(new Map());
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState('');
  const [favoriteIds, setFavoriteIds] = useState<Set<number>>(new Set());
  const [filterType, setFilterType] = useState<FilterType>('all');

  // Filter recommendations based on selected filter — memoized so the array
  // reference only changes when recommendations or filterType actually change,
  // not on every re-render (which would reset the infinite scroll state).
  const filteredRecommendations = useMemo(
    () =>
      recommendations.filter((rec) => {
        if (filterType === 'movies') return rec.type === 'movie';
        if (filterType === 'tv') return rec.type === 'tv';
        return true;
      }),
    [recommendations, filterType]
  );

  // Infinite scroll hook
  const {
    displayedItems: displayedRecommendations,
    hasMore: hasMoreRecommendations,
    observerTarget: recommendationsObserverTarget,
  } = useInfiniteScroll(filteredRecommendations, { initialSize: 8, loadMoreSize: 8 });

  useEffect(() => {
    const loadRecommendations = async () => {
      try {
        setLoading(true);
        setError('');

        const tmdbClient = getTMDBClient();
        const watchHistoryForSeeds = feedSettings.includeWatchHistory ? watchHistory : [];
        const favoritesForSeeds = feedSettings.includeFavorites ? favorites : [];
        const seenKeys = new Set(
          [...watchHistoryForSeeds, ...favoritesForSeeds, ...alreadyWatched].map((item) => `${item.type}-${item.id}`)
        );

        const seedItems = [
          ...alreadyWatched
            .slice(0, 3)
            .map((item) => ({ ...item, source: 'watched' as const })),
          ...watchHistoryForSeeds
            .slice(0, 3)
            .map((item) => ({ ...item, source: 'history' as const })),
          ...favoritesForSeeds
            .slice(0, 3)
            .map((item) => ({ ...item, source: 'favorite' as const })),
        ];

        if (feedSettings.includePersonalized && seedItems.length > 0) {
          if (!tmdbClient) {
            setError('Failed to initialize TMDB client');
            setLoading(false);
            return;
          }

          const personalizedMap = new Map<string, Recommendation>();
          const results = await Promise.allSettled(
            seedItems.map((seed) =>
              seed.type === 'movie'
                ? tmdbClient.getMovieRecommendations(seed.id)
                : tmdbClient.getTVRecommendations(seed.id)
            )
          );

          results.forEach((result, index) => {
            if (result.status !== 'fulfilled') return;
            const seed = seedItems[index];
            const reason =
              seed.source === 'watched'
                ? `Because you watched ${seed.title}`
                : seed.source === 'history'
                ? `Because you watched ${seed.title}`
                : `Because you liked ${seed.title}`;

            result.value.forEach((rec) => {
              const recType = 'title' in rec ? 'movie' : 'tv';
              const key = `${recType}-${rec.id}`;
              if (seenKeys.has(key) || personalizedMap.has(key)) return;
              personalizedMap.set(key, {
                id: rec.id,
                title: 'title' in rec ? rec.title : rec.name,
                type: recType,
                reason,
                source: 'personalized',
              });
            });
          });

          const personalizedRecommendations = Array.from(personalizedMap.values()).slice(0, 12);
          if (personalizedRecommendations.length > 0) {
            setRecommendations(personalizedRecommendations);
            setLoading(false);
            return;
          }
        }

        let aiRecommendations: Recommendation[] | null = null;
        if (feedSettings.includeAi) {
          const cachedAI = getCachedRecommendations();
          if (cachedAI) {
            aiRecommendations = cachedAI.map((item) => ({ ...item, source: 'ai' }));
          } else if (watchHistory.length > 0 || favorites.length > 0) {
            try {
              const response = await fetch('/api/recommendations', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  watchHistory,
                  favorites,
                }),
              });

              if (response.ok) {
                const data = await response.json();
                if (data.recommendations && data.recommendations.length > 0) {
                  setCachedRecommendations(data.recommendations);
                  aiRecommendations = data.recommendations.map((item: AiRecommendation) => ({
                    ...item,
                    source: 'ai',
                  }));
                }
              }
            } catch (err) {
              console.error('[v0] AI Recommendations error:', err);
            }
          }
        }

        if (aiRecommendations && aiRecommendations.length > 0) {
          setRecommendations(aiRecommendations);
          setLoading(false);
          return;
        }

        if (!feedSettings.includeTrending) {
          setRecommendations([]);
          setLoading(false);
          return;
        }

        if (!tmdbClient) {
          setError('Failed to initialize TMDB client');
          setLoading(false);
          return;
        }

        // Check if we have cached trending data
        const cachedTrending = getCookie('trending_cache');
        if (cachedTrending) {
          try {
            const trendingData = JSON.parse(cachedTrending);
            const trendingRecs = [
              ...trendingData.movies.slice(0, 6).map((m: TMDBMovie) => ({
                id: m.id,
                title: m.title,
                type: 'movie' as const,
                reason: '🔥 Currently Trending',
                source: 'trending' as const,
              })),
              ...trendingData.tvShows.slice(0, 6).map((t: TMDBTVShow) => ({
                id: t.id,
                title: t.name,
                type: 'tv' as const,
                reason: '🔥 Currently Trending',
                source: 'trending' as const,
              })),
            ];
            setRecommendations(trendingRecs);
            setLoading(false);
            return;
          } catch (err) {
            console.error('[v0] Cache parse error:', err);
          }
        }

        // Fetch trending data from TMDB
        const [trendingMovies, trendingShows] = await Promise.all([
          tmdbClient.getTrendingMovies(),
          tmdbClient.getTrendingTVShows(),
        ]);

        const trendingRecs = [
          ...trendingMovies.slice(0, 6).map((m) => ({
            id: m.id,
            title: m.title,
            type: 'movie' as const,
            reason: '🔥 Currently Trending',
            source: 'trending' as const,
          })),
          ...trendingShows.slice(0, 6).map((t) => ({
            id: t.id,
            title: t.name,
            type: 'tv' as const,
            reason: '🔥 Currently Trending',
            source: 'trending' as const,
          })),
        ];

        setRecommendations(trendingRecs);
        setCookie('trending_cache', JSON.stringify({ movies: trendingMovies, tvShows: trendingShows }), 1);
      } catch (err: any) {
        console.error('[v0] Load recommendations error:', err.message);
        setError('Failed to load recommendations');
      } finally {
        setLoading(false);
      }
    };

    loadRecommendations();
  }, [watchHistory, favorites, alreadyWatched, feedSettings]);

  // Fetch full media details for recommendations
  useEffect(() => {
    if (recommendations.length === 0) return;

    const fetchMediaDetails = async () => {
      try {
        setDetailsLoading(true);
        const tmdbClient = getTMDBClient();
        if (!tmdbClient) return;

        const newMediaDetails = new Map(mediaDetails);
        const newFavoriteIds = new Set<number>();

        for (const rec of recommendations) {
          const key = `${rec.type}-${rec.id}`;
          if (newMediaDetails.has(key)) continue;

          try {
            const details =
              rec.type === 'movie'
                ? await tmdbClient.getMovieDetails(rec.id)
                : await tmdbClient.getTVShowDetails(rec.id);

            const mediaWithReason = { ...details, reason: rec.reason };
            newMediaDetails.set(key, mediaWithReason);

            if (isFavorite(rec.id, rec.type)) {
              newFavoriteIds.add(rec.id);
            }
          } catch (err) {
            console.error(`[v0] Failed to fetch ${rec.type} ${rec.id}:`, err);
          }
        }

        setMediaDetails(newMediaDetails);
        setFavoriteIds(newFavoriteIds);
      } catch (err) {
        console.error('[v0] Error fetching media details:', err);
      } finally {
        setDetailsLoading(false);
      }
    };

    fetchMediaDetails();
  }, [recommendations, isFavorite]);

  const handleFavoriteClick = (
    e: React.MouseEvent,
    item: RecommendedMedia,
    type: 'movie' | 'tv'
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const isCurrentlyFavorite = favoriteIds.has(item.id);

    if (isCurrentlyFavorite) {
      removeFavorite(item.id, type);
      setFavoriteIds((prev) => {
        const newSet = new Set(prev);
        newSet.delete(item.id);
        return newSet;
      });
    } else {
      addFavorite({
        id: item.id,
        type,
        title: 'title' in item ? item.title : item.name,
        poster_path: item.poster_path,
        overview: item.overview,
        vote_average: item.vote_average,
        date: 'release_date' in item ? item.release_date : item.first_air_date,
      });
      setFavoriteIds((prev) => new Set([...prev, item.id]));
    }
  };

  if (recommendations.length === 0 && !loading) {
    return (
      <div className="text-center py-12 text-gray-400">
        <Lightbulb className="w-8 h-8 mx-auto mb-2 opacity-50" />
        <p>No recommendations available. Update your feed settings or watch/like content to get started.</p>
      </div>
    );
  }

  const tmdbClient = getTMDBClient();

  return (
    <div>
      {loading && (
        <div className="text-center py-8">
          <p className="text-gray-400">Loading recommendations...</p>
        </div>
      )}

      {error && (
        <div className="text-center py-4">
          <p className="text-amber-400 text-sm">{error}</p>
        </div>
      )}

      {recommendations.length > 0 && (
        <>
          <div className="mb-6 flex gap-2 flex-wrap">
            <Button
              variant={filterType === 'all' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilterType('all')}
              className="flex items-center gap-2"
            >
              <TrendingUp className="w-4 h-4" />
              All
            </Button>
            <Button
              variant={filterType === 'movies' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilterType('movies')}
              className="flex items-center gap-2"
            >
              <TrendingUp className="w-4 h-4" />
              Movies
            </Button>
            <Button
              variant={filterType === 'tv' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilterType('tv')}
              className="flex items-center gap-2"
            >
              <TrendingUp className="w-4 h-4" />
              TV Shows
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {displayedRecommendations.map((rec) => {
              const key = `${rec.type}-${rec.id}`;
              const media = mediaDetails.get(key);

              if (!media) {
                return (
                  <div
                    key={key}
                    className="rounded-xl overflow-hidden bg-gradient-to-br from-gray-800 to-gray-900 animate-pulse"
                    style={{ aspectRatio: '2/3' }}
                  />
                );
              }

              const title = 'title' in media ? media.title : media.name;
              const imageUrl = tmdbClient?.getImageUrl(media.poster_path, 'w342');
              const isFav = favoriteIds.has(media.id);
              const year =
                'release_date' in media ? media.release_date?.slice(0, 4) : media.first_air_date?.slice(0, 4);
              const badge =
                rec.source === 'ai'
                  ? { label: 'AI Pick', className: 'bg-blue-600/80' }
                  : rec.source === 'personalized'
                  ? { label: 'For You', className: 'bg-purple-600/80' }
                  : { label: 'Trending', className: 'bg-amber-500/80' };

              return (
                <div key={key} className="group h-full">
                  <Link href={`/detail/${rec.type}/${media.id}`} className="h-full">
                    <div className="relative h-full rounded-xl overflow-hidden bg-gradient-to-br from-gray-800 to-gray-900 shadow-lg hover:shadow-2xl transition-all duration-300 hover:-translate-y-2 cursor-pointer border border-gray-700/50 hover:border-gray-600">
                      {/* Image Container */}
                      <div className="relative aspect-[2/3] overflow-hidden bg-black/40">
                        {imageUrl ? (
                          <Image
                            src={imageUrl}
                            alt={title}
                            fill
                            className="object-cover group-hover:scale-110 transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                            No Image
                          </div>
                        )}

                        {/* Gradient Overlay */}
                        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

                        {/* Play Button - Overlay on Hover */}
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                          <div className="bg-white/30 backdrop-blur-sm p-4 rounded-full hover:bg-white/50 transition-all">
                            <svg className="w-8 h-8 text-white fill-white" viewBox="0 0 24 24">
                              <polygon points="5 3 19 12 5 21 5 3" />
                            </svg>
                          </div>
                        </div>

                        {/* Favorite Button */}
                        <Button
                          size="icon"
                          variant="ghost"
                          className="absolute top-3 right-3 bg-black/60 hover:bg-red-600/80 backdrop-blur-sm rounded-full transition-all duration-300 z-10"
                          onClick={(e) => handleFavoriteClick(e, media, rec.type)}
                        >
                          <Heart
                            className="w-5 h-5"
                            fill={isFav ? 'currentColor' : 'none'}
                            color={isFav ? '#ef4444' : 'white'}
                          />
                        </Button>

                        {/* Rating Badge */}
                        <div className="absolute bottom-3 left-3 bg-black/70 backdrop-blur-sm px-2 py-1 rounded-lg flex items-center gap-1">
                          <span className="text-xs font-bold text-yellow-400">★</span>
                          <span className="text-xs font-semibold text-white">{media.vote_average.toFixed(1)}</span>
                        </div>

                        {/* Recommendation Badge */}
                        <div className={`absolute top-3 left-3 ${badge.className} backdrop-blur-sm px-2 py-1 rounded-lg`}>
                          <span className="text-xs font-semibold text-white flex items-center gap-1">
                            <Lightbulb className="w-3 h-3" />
                            {badge.label}
                          </span>
                        </div>
                      </div>

                      {/* Content Section */}
                      <div className="p-4 flex-1 flex flex-col gap-2 bg-gradient-to-b from-black/40 to-black/80">
                        <div>
                          <h3 className="font-bold text-sm leading-tight text-white line-clamp-2 group-hover:text-transparent group-hover:bg-gradient-to-r group-hover:from-purple-400 group-hover:to-pink-400 group-hover:bg-clip-text transition-all duration-300">
                            {title}
                          </h3>
                          <p className="text-xs text-blue-300 mt-1 line-clamp-2">{media.reason}</p>
                        </div>

                        <div className="flex items-center justify-between mt-auto pt-2 border-t border-gray-600/30">
                          <span className="text-xs text-gray-400 font-medium">{year}</span>
                          <span className="text-xs px-2 py-1 bg-purple-600/40 text-purple-300 rounded-full font-semibold">
                            {rec.type === 'movie' ? 'Film' : 'Series'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </Link>
                </div>
              );
              })}
            </div>
          {/* Infinite scroll sentinel — always in DOM so the observer can attach */}
          <div ref={recommendationsObserverTarget} className="py-8 text-center text-gray-400">
            {hasMoreRecommendations && 'Loading more...'}
          </div>
        </>
      )}
    </div>
  );
}
