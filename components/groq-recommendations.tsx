'use client';

import { useEffect, useState } from 'react';
import { useAppStore } from '@/lib/store';
import { getCachedRecommendations, setCachedRecommendations } from '@/lib/cookies';
import { getTMDBClient, TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import Image from 'next/image';
import { Lightbulb, Heart } from 'lucide-react';
import { useInfiniteScroll } from '@/lib/hooks/useInfiniteScroll';

interface Recommendation {
  id: number;
  title: string;
  type: 'movie' | 'tv';
  reason: string;
}

interface RecommendedMedia extends TMDBMovie | TMDBTVShow {
  reason?: string;
}

export function GroqRecommendations() {
  const { watchHistory, favorites, addFavorite, removeFavorite, isFavorite } = useAppStore();
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [mediaDetails, setMediaDetails] = useState<Map<string, RecommendedMedia>>(new Map());
  const [loading, setLoading] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState('');
  const [favoriteIds, setFavoriteIds] = useState<Set<number>>(new Set());

  // Infinite scroll hook
  const {
    displayedItems: displayedRecommendations,
    hasMore: hasMoreRecommendations,
    observerTarget: recommendationsObserverTarget,
  } = useInfiniteScroll(recommendations, { initialSize: 8, loadMoreSize: 8 });

  useEffect(() => {
    // Check if we have cached recommendations
    const cached = getCachedRecommendations();
    if (cached && cached.length > 0) {
      setRecommendations(cached);
      return;
    }

    // Only generate recommendations if user has watch history or favorites
    if (watchHistory.length === 0 && favorites.length === 0) {
      return;
    }

    const generateRecommendations = async () => {
      try {
        setLoading(true);
        setError('');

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

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || 'Failed to get recommendations');
        }

        const data = await response.json();
        if (data.recommendations && data.recommendations.length > 0) {
          setRecommendations(data.recommendations);
          setCachedRecommendations(data.recommendations);
        }
      } catch (err: any) {
        console.error('[v0] Recommendations error:', err.message);
        setError('Could not generate recommendations');
      } finally {
        setLoading(false);
      }
    };

    generateRecommendations();
  }, [watchHistory, favorites]);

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
    return null;
  }

  const tmdbClient = getTMDBClient();

  return (
    <div>
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-4">
          <Lightbulb className="w-5 h-5 text-blue-400" />
          <h2 className="text-2xl font-bold text-white">AI Recommendations</h2>
        </div>

        {loading && (
          <div className="text-center py-8">
            <p className="text-gray-400">Generating personalized recommendations...</p>
          </div>
        )}

        {error && (
          <div className="text-center py-4">
            <p className="text-amber-400 text-sm">{error}</p>
          </div>
        )}

        {recommendations.length > 0 && (
          <>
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

                        {/* AI Recommendation Badge */}
                        <div className="absolute top-3 left-3 bg-blue-600/80 backdrop-blur-sm px-2 py-1 rounded-lg">
                          <span className="text-xs font-semibold text-white flex items-center gap-1">
                            <Lightbulb className="w-3 h-3" />
                            AI Pick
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
            {hasMoreRecommendations && (
              <div ref={recommendationsObserverTarget} className="py-8 text-center text-gray-400">
                Loading more recommendations...
              </div>
            )}
          </>
        )}
        {recommendations.length === 0 && !loading && (
          <div className="text-center py-8 text-gray-400">
            No recommendations available yet. Watch or favorite some shows to get started!
          </div>
        )}
      </div>
    </div>
  );
}
