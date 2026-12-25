'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '@/lib/store';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { getCachedRecommendations, setCachedRecommendations, getCookie, setCookie } from '@/lib/cookies';
import { fetchMovieRecommendations, fetchTVRecommendations, fetchTrendingMovies, fetchTrendingTVShows, fetchMovieDetails, fetchTVShowDetails } from '@/lib/api';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import { TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import Image from 'next/image';
import { Lightbulb, Heart, TrendingUp, Sparkles, CheckCircle, ArrowLeft, Film, Tv, Play, Star } from '@/components/icons';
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
  _failed?: boolean; // Added to prevent infinite retry loops on broken API calls
}

type FilterType = 'all' | 'movies' | 'tv';

export function GroqRecommendations() {
  const { watchHistory, favorites, alreadyWatched, feedSettings } = useAppStore();
  const { addFavorite, removeFavorite, addToAlreadyWatched, removeFromAlreadyWatched } = useBackendActions();

  const [mainRecommendations, setMainRecommendations] = useState<Recommendation[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [mediaDetails, setMediaDetails] = useState<Map<string, RecommendedMedia>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterType, setFilterType] = useState<FilterType>('all');
  const [similarSeedTitle, setSimilarSeedTitle] = useState<string | null>(null);
  const [similarLoading, setSimilarLoading] = useState(false);

  // Derive sets directly from the global store to prevent infinite render loops
  const favoriteIds = useMemo(() => new Set(favorites.map(f => f.id)), [favorites]);
  const watchedIds = useMemo(() => new Set(alreadyWatched.map(w => w.id)), [alreadyWatched]);

  const filteredRecommendations = useMemo(
    () =>
      recommendations.filter((rec) => {
        if (filterType === 'movies') return rec.type === 'movie';
        if (filterType === 'tv') return rec.type === 'tv';
        return true;
      }),
    [recommendations, filterType]
  );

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

        const watchHistoryForSeeds = feedSettings.includeWatchHistory ? watchHistory : [];
        const favoritesForSeeds = feedSettings.includeFavorites ? favorites : [];
        const seenKeys = new Set(
          [...watchHistoryForSeeds, ...favoritesForSeeds, ...alreadyWatched].map((item) => `${item.type}-${item.id}`)
        );

        const seedItems = [
          ...alreadyWatched.slice(0, 3).map((item) => ({ ...item, source: 'watched' as const })),
          ...watchHistoryForSeeds.slice(0, 3).map((item) => ({ ...item, source: 'history' as const })),
          ...favoritesForSeeds.slice(0, 3).map((item) => ({ ...item, source: 'favorite' as const })),
        ];

        if (feedSettings.includePersonalized && seedItems.length > 0) {
          const personalizedMap = new Map<string, Recommendation>();
          const results = await Promise.allSettled(
            seedItems.map((seed) =>
              seed.type === 'movie'
                ? fetchMovieRecommendations(seed.id).then((r) => r.results)
                : fetchTVRecommendations(seed.id).then((r) => r.results)
            )
          );

          results.forEach((result, index) => {
            if (result.status !== 'fulfilled') return;
            const seed = seedItems[index];
            const reason =
              seed.source === 'watched' || seed.source === 'history'
                ? `Because you watched ${seed.title}`
                : `Because you liked ${seed.title}`;

            result.value.forEach((rec: any) => {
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

          // Allow a larger pool of items for the infinite scroll
          const personalizedRecommendations = Array.from(personalizedMap.values()).slice(0, 60);
          if (personalizedRecommendations.length > 0) {
            setMainRecommendations(personalizedRecommendations);
            setRecommendations(personalizedRecommendations);
            setLoading(false);
            return;
          }
        }

        let aiRecommendations: Recommendation[] | null = null;
        if (feedSettings.includeAi) {
          const cachedAI = getCachedRecommendations();
          if (cachedAI) {
            aiRecommendations = cachedAI.map((item) => ({ ...item, source: 'ai' as const }));
          } else if (watchHistory.length > 0 || favorites.length > 0) {
            try {
              const response = await fetch('/api/recommendations', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ watchHistory, favorites }),
              });
              if (response.ok) {
                const data = await response.json();
                if (data.recommendations?.length > 0) {
                  setCachedRecommendations(data.recommendations);
                  aiRecommendations = data.recommendations.map((item: AiRecommendation) => ({ ...item, source: 'ai' as const }));
                }
              }
            } catch (err) {
              console.error('[freeplix] AI Recommendations error:', err);
            }
          }
        }

        if (aiRecommendations && aiRecommendations.length > 0) {
          setMainRecommendations(aiRecommendations);
          setRecommendations(aiRecommendations);
          setLoading(false);
          return;
        }

        if (!feedSettings.includeTrending) {
          setMainRecommendations([]);
          setRecommendations([]);
          setLoading(false);
          return;
        }

        const cachedTrending = getCookie('trending_cache');
        if (cachedTrending) {
          try {
            const trendingData = JSON.parse(cachedTrending);
            const recs = [
              ...trendingData.movies.map((m: TMDBMovie) => ({ id: m.id, title: m.title, type: 'movie' as const, reason: '🔥 Currently Trending', source: 'trending' as const })),
              ...trendingData.tvShows.map((t: TMDBTVShow) => ({ id: t.id, title: t.name, type: 'tv' as const, reason: '🔥 Currently Trending', source: 'trending' as const })),
            ];
            setMainRecommendations(recs);
            setRecommendations(recs);
            setLoading(false);
            return;
          } catch (err) {
            console.error('[freeplix] Cache parse error:', err);
          }
        }

        const [{ results: trendingMovies }, { results: trendingShows }] = await Promise.all([
          fetchTrendingMovies(),
          fetchTrendingTVShows(),
        ]);

        const trendingRecs = [
          ...trendingMovies.map((m: TMDBMovie) => ({ id: m.id, title: m.title, type: 'movie' as const, reason: '🔥 Currently Trending', source: 'trending' as const })),
          ...trendingShows.map((t: TMDBTVShow) => ({ id: t.id, title: t.name, type: 'tv' as const, reason: '🔥 Currently Trending', source: 'trending' as const })),
        ];
        
        setMainRecommendations(trendingRecs);
        setRecommendations(trendingRecs);
        setCookie('trending_cache', JSON.stringify({ movies: trendingMovies, tvShows: trendingShows }), 1);
      } catch (err: any) {
        console.error('[freeplix] Load recommendations error:', err.message);
        setError('Failed to load recommendations');
      } finally {
        setLoading(false);
      }
    };

    loadRecommendations();
  }, [watchHistory, favorites, alreadyWatched, feedSettings]);

  // Fetch details ONLY for the currently displayed items to optimize infinite scrolling
  useEffect(() => {
    if (displayedRecommendations.length === 0) return;

    const itemsToFetch = displayedRecommendations.filter(
      rec => !mediaDetails.has(`${rec.type}-${rec.id}`)
    );

    if (itemsToFetch.length === 0) return;

    const fetchMissingDetails = async () => {
      const results = await Promise.all(
        itemsToFetch.map(async (rec) => {
          try {
            const details = rec.type === 'movie'
              ? await fetchMovieDetails(rec.id)
              : await fetchTVShowDetails(rec.id);
            return { key: `${rec.type}-${rec.id}`, data: { ...details, reason: rec.reason } as RecommendedMedia };
          } catch (err) {
            console.error(`[freeplix] Failed to fetch ${rec.type} ${rec.id}:`, err);
            // FIX: Mark as failed so the component doesn't keep retrying and freeze the scroll
            return { key: `${rec.type}-${rec.id}`, data: { id: rec.id, _failed: true } as unknown as RecommendedMedia };
          }
        })
      );

      setMediaDetails(prev => {
        const next = new Map(prev);
        let changed = false;
        results.forEach(res => {
          if (res && !next.has(res.key)) {
            next.set(res.key, res.data);
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    };

    fetchMissingDetails();
  }, [displayedRecommendations, mediaDetails]);

  const handleFavoriteClick = (e: React.MouseEvent, item: RecommendedMedia, type: 'movie' | 'tv') => {
    e.preventDefault();
    e.stopPropagation();
    if (favoriteIds.has(item.id)) {
      removeFavorite(item.id, type);
    } else {
      addFavorite({ 
        id: item.id, 
        type, 
        title: 'title' in item ? (item as any).title : (item as any).name, 
        poster_path: item.poster_path, 
        overview: item.overview, 
        vote_average: item.vote_average, 
        date: 'release_date' in item ? (item as any).release_date : (item as any).first_air_date 
      });
    }
  };

  const handleWatchedClick = (e: React.MouseEvent, item: RecommendedMedia, type: 'movie' | 'tv') => {
    e.preventDefault();
    e.stopPropagation();
    if (watchedIds.has(item.id)) {
      removeFromAlreadyWatched(item.id, type);
    } else {
      addToAlreadyWatched({
        id: item.id,
        type,
        title: 'title' in item ? (item as any).title : (item as any).name,
        poster_path: item.poster_path,
        addedAt: Date.now(),
      });
    }
  };

  const handleSuggestSimilar = async (e: React.MouseEvent, item: RecommendedMedia, type: 'movie' | 'tv') => {
    e.preventDefault();
    e.stopPropagation();
    const title = 'title' in item ? (item as any).title : (item as any).name;
    setSimilarSeedTitle(title);
    setSimilarLoading(true);
    try {
      const result = type === 'movie'
        ? await fetchMovieRecommendations(item.id)
        : await fetchTVRecommendations(item.id);
      const recs: Recommendation[] = result.results.slice(0, 40).map((rec: any) => {
        const recType = 'title' in rec ? 'movie' : 'tv';
        return {
          id: rec.id,
          title: 'title' in rec ? rec.title : rec.name,
          type: recType,
          reason: `Because you like ${title}`,
          source: 'personalized' as const,
        };
      });
      setRecommendations(recs);
    } catch (err) {
      console.error('[freeplix] Suggest similar error:', err);
      setSimilarSeedTitle(null);
    } finally {
      setSimilarLoading(false);
    }
  };

  const handleBackToForYou = () => {
    setSimilarSeedTitle(null);
    setRecommendations(mainRecommendations);
  };

  if (recommendations.length === 0 && !loading) {
    return (
      <div className="text-center py-12 text-gray-400">
        <Lightbulb className="w-8 h-8 mx-auto mb-2 opacity-50" />
        <p>No recommendations available. Update your feed settings or watch/like content to get started.</p>
      </div>
    );
  }

  return (
    <div>
      {loading && <div className="text-center py-8"><p className="text-gray-400">Loading recommendations...</p></div>}
      {error && <div className="text-center py-4"><p className="text-amber-400 text-sm">{error}</p></div>}

      {recommendations.length > 0 && (
        <>
          <div className="mb-6 flex gap-2 flex-wrap items-center">
            {similarSeedTitle ? (
              <>
                <Button variant="outline" size="sm" onClick={handleBackToForYou} className="flex items-center gap-2">
                  <ArrowLeft className="w-4 h-4" /> Back to For You
                </Button>
                <span className="text-sm text-blue-300 flex items-center gap-1">
                  <Sparkles className="w-4 h-4" /> Similar to <strong className="text-white ml-1">{similarSeedTitle}</strong>
                </span>
              </>
            ) : (
              <>
                <Button variant={filterType === 'all' ? 'default' : 'outline'} size="sm" onClick={() => setFilterType('all')} className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4" /> All
                </Button>
                <Button variant={filterType === 'movies' ? 'default' : 'outline'} size="sm" onClick={() => setFilterType('movies')} className="flex items-center gap-2">
                  <Film className="w-4 h-4" /> Movies
                </Button>
                <Button variant={filterType === 'tv' ? 'default' : 'outline'} size="sm" onClick={() => setFilterType('tv')} className="flex items-center gap-2">
                  <Tv className="w-4 h-4" /> TV Shows
                </Button>
              </>
            )}
          </div>

          {similarLoading && (
            <div className="text-center py-8"><p className="text-gray-400">Finding similar titles...</p></div>
          )}

          {!similarLoading && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
              {displayedRecommendations.map((rec) => {
                const key = `${rec.type}-${rec.id}`;
                const media = mediaDetails.get(key);

                if (!media) {
                  return <div key={key} className="rounded-xl overflow-hidden bg-gradient-to-br from-gray-800 to-gray-900 animate-pulse" style={{ aspectRatio: '2/3' }} />;
                }

                // Skip broken API calls so they don't break the UI
                if (media._failed) return null;

                const title = 'title' in media ? media.title : media.name;
                const imageUrl = getTMDBImageUrl(media.poster_path, 'w342');
                const isFav = favoriteIds.has(media.id);
                const isWatched = watchedIds.has(media.id);
                const year = 'release_date' in media ? media.release_date?.slice(0, 4) : media.first_air_date?.slice(0, 4);
                const badge =
                  rec.source === 'ai' ? { label: 'AI Pick', className: 'bg-blue-600/80' } :
                  rec.source === 'personalized' ? { label: 'For You', className: 'bg-purple-600/80' } :
                  { label: 'Trending', className: 'bg-amber-500/80' };

                return (
                  <div key={key} className="group h-full">
                      <div className="relative h-full rounded-xl overflow-hidden bg-gradient-to-br from-gray-800 to-gray-900 shadow-lg hover:shadow-2xl transition-all duration-300 hover:-translate-y-2 cursor-pointer border border-gray-700/50 hover:border-gray-600">
                        <Link href={`/detail/${rec.type}/${media.id}`} className="absolute inset-0 z-10" aria-label={`Open details for ${title}`} />
                        <div className="relative aspect-[2/3] overflow-hidden bg-black/40">
                          {imageUrl ? (
                            <Image src={imageUrl} alt={title || 'Media'} fill className="object-cover group-hover:scale-110 transition-transform duration-500" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-muted-foreground">No Image</div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
                            <div className="bg-white/30 backdrop-blur-sm p-4 rounded-full hover:bg-white/50 transition-all">
                              <Play className="w-8 h-8 text-white fill-white" />
                            </div>
                          </div>

                          {/* Favorite Button */}
                          <Button size="icon" variant="ghost" className="absolute top-3 right-3 bg-black/60 hover:bg-red-600/80 backdrop-blur-sm rounded-full transition-all duration-300 z-20" onClick={(e) => handleFavoriteClick(e, media, rec.type)}>
                            <Heart className="w-5 h-5" fill={isFav ? 'currentColor' : 'none'} color={isFav ? '#ef4444' : 'white'} />
                          </Button>

                          {/* Watched Button */}
                          <Button
                            size="icon"
                            variant="ghost"
                            className="absolute top-12 right-3 bg-black/60 hover:bg-green-600/80 backdrop-blur-sm rounded-full transition-all duration-300 z-20"
                            onClick={(e) => handleWatchedClick(e, media, rec.type)}
                            title={isWatched ? 'Remove from Watched' : 'Mark as Watched'}
                          >
                            <CheckCircle className="w-5 h-5" fill={isWatched ? 'currentColor' : 'none'} color={isWatched ? '#22c55e' : 'white'} />
                          </Button>

                          {/* Suggest Similar Button */}
                          <Button
                            size="icon"
                            variant="ghost"
                            className="absolute top-[5.5rem] right-3 bg-black/60 hover:bg-blue-600/80 backdrop-blur-sm rounded-full transition-all duration-300 z-20"
                            onClick={(e) => handleSuggestSimilar(e, media, rec.type)}
                            title={`Find titles similar to ${title}`}
                          >
                            <Sparkles className="w-5 h-5 text-white" />
                          </Button>

                          <div className="absolute bottom-3 left-3 bg-black/70 backdrop-blur-sm px-2 py-1 rounded-lg flex items-center gap-1">
                            <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400" />
                            <span className="text-xs font-semibold text-white">{media.vote_average?.toFixed(1) || '0.0'}</span>
                          </div>
                          <div className={`absolute top-3 left-3 ${badge.className} backdrop-blur-sm px-2 py-1 rounded-lg`}>
                            <span className="text-xs font-semibold text-white flex items-center gap-1">
                              <Lightbulb className="w-3 h-3" /> {badge.label}
                            </span>
                          </div>
                        </div>
                        <div className="p-4 flex-1 flex flex-col gap-2 bg-gradient-to-b from-black/40 to-black/80">
                          <div>
                            <h3 className="font-bold text-sm leading-tight text-white line-clamp-2 group-hover:text-transparent group-hover:bg-gradient-to-r group-hover:from-purple-400 group-hover:to-pink-400 group-hover:bg-clip-text transition-all duration-300">{title}</h3>
                            <p className="text-xs text-blue-300 mt-1 line-clamp-2">{media.reason}</p>
                          </div>
                          <div className="flex items-center justify-between mt-auto pt-2 border-t border-gray-600/30">
                            <span className="text-xs text-gray-400 font-medium">{year}</span>
                            <span className="text-xs px-2 py-1 bg-purple-600/40 text-purple-300 rounded-full font-semibold">{rec.type === 'movie' ? 'Film' : 'Series'}</span>
                          </div>
                        </div>
                      </div>
                  </div>
                );
              })}
            </div>
          )}
          <div ref={recommendationsObserverTarget} className="py-8 text-center text-gray-400">
            {hasMoreRecommendations && 'Loading more...'}
          </div>
        </>
      )}
    </div>
  );
}
