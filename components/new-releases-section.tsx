'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { fetchNewReleases, NewReleaseCategory } from '@/lib/api';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import { Button } from '@/components/ui/button';
import { Heart, CheckCircle, Bookmark, Flame, Film, Tv, CalendarClock } from 'lucide-react';
import { SkeletonGrid } from '@/components/skeletons';

type NewReleaseMedia =
  | (TMDBMovie & { media_type: 'movie'; badge?: string })
  | (TMDBTVShow & { media_type: 'tv'; badge?: string });

const WATCHED_BUTTON_OFFSET_CLASS = 'left-14';

const CATEGORIES: Array<{
  id: NewReleaseCategory;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'all', label: 'All New', icon: Flame },
  { id: 'movies', label: 'New Movies', icon: Film },
  { id: 'shows', label: 'New Shows', icon: Tv },
  { id: 'upcoming', label: 'Upcoming', icon: CalendarClock },
];

function formatDateLabel(dateStr?: string): string {
  if (!dateStr) return '';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr.slice(0, 4);
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export interface NewReleasesSectionProps {
  initialItems?: NewReleaseMedia[];
  initialNextPage?: number;
  initialHasMore?: boolean;
}

export default function NewReleasesSection({
  initialItems = [],
  initialNextPage = 2,
  initialHasMore = true,
}: NewReleasesSectionProps) {
  const {
    favorites,
    watchHistory,
    alreadyWatched,
    watchlist,
    addFavorite,
    removeFavorite,
    addToAlreadyWatched,
    removeFromAlreadyWatched,
    addToWatchlist,
    removeFromWatchlist,
  } = useBackendActions();

  const hasInitialData = initialItems.length > 0;
  const [category, setCategory] = useState<NewReleaseCategory>('all');
  const [items, setItems] = useState<NewReleaseMedia[]>(initialItems);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(!hasInitialData);
  const [error, setError] = useState('');
  const [hydrated, setHydrated] = useState(false);

  const observerTarget = useRef<HTMLDivElement>(null);
  const isFetching = useRef(false);
  const nextPageRef = useRef(hasInitialData ? initialNextPage : 1);
  const requestIdRef = useRef(0);
  const skippedInitialFetchRef = useRef(hasInitialData);

  useEffect(() => {
    setHydrated(true);
  }, []);

  const favoriteKeys = useMemo(
    () => new Set(favorites.map((f) => `${f.type}-${f.id}`)),
    [favorites]
  );
  const watchedKeys = useMemo(
    () =>
      new Set([
        ...alreadyWatched.map((w) => `${w.type}-${w.id}`),
        ...watchHistory.map((h) => `${h.type}-${h.id}`),
      ]),
    [alreadyWatched, watchHistory]
  );
  const watchlistKeys = useMemo(
    () => new Set(watchlist.map((w) => `${w.type}-${w.id}`)),
    [watchlist]
  );

  const visibleItems = useMemo(() => {
    if (!hydrated) return items;
    return items.filter((item) => !watchedKeys.has(`${item.media_type}-${item.id}`));
  }, [items, hydrated, watchedKeys]);

  const loadPage = useCallback(async (targetCategory: NewReleaseCategory, pageNum: number, replace = false) => {
    if (isFetching.current && !replace) return;

    const currentRequestId = ++requestIdRef.current;
    isFetching.current = true;
    setLoading(true);
    if (replace) {
      setInitialLoading(true);
      setError('');
    }

    try {
      const { results, hasMore: moreAvailable, nextPage } = await fetchNewReleases(targetCategory, pageNum);
      if (currentRequestId !== requestIdRef.current) return;

      const typedResults = (results ?? []) as NewReleaseMedia[];
      nextPageRef.current = nextPage ?? pageNum + 1;
      setHasMore(Boolean(moreAvailable));
      setItems((prev) => {
        if (replace) return typedResults;
        const existingKeys = new Set(prev.map((item) => `${item.media_type}-${item.id}`));
        return [
          ...prev,
          ...typedResults.filter((item) => !existingKeys.has(`${item.media_type}-${item.id}`)),
        ];
      });
      setError('');
    } catch (err) {
      if (currentRequestId !== requestIdRef.current) return;
      console.error('[NewReleasesSection] Failed to fetch new releases:', err);
      setError('Could not load new updates from TMDB. Please try again.');
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setLoading(false);
        setInitialLoading(false);
        isFetching.current = false;
      }
    }
  }, []);

  useEffect(() => {
    if (skippedInitialFetchRef.current && category === 'all') {
      skippedInitialFetchRef.current = false;
      return;
    }
    nextPageRef.current = 1;
    setItems([]);
    setHasMore(true);
    loadPage(category, 1, true);
  }, [category, loadPage]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasMore && !isFetching.current && !initialLoading) {
          loadPage(category, nextPageRef.current, false);
        }
      },
      { threshold: 0.1 }
    );
    const target = observerTarget.current;
    if (target) observer.observe(target);
    return () => {
      if (target) observer.unobserve(target);
    };
  }, [hasMore, category, loadPage, initialLoading]);

  const handleFavoriteClick = (e: React.MouseEvent, item: NewReleaseMedia) => {
    e.preventDefault();
    e.stopPropagation();
    const key = `${item.media_type}-${item.id}`;
    const title = item.media_type === 'movie' ? item.title : item.name;
    const date = item.media_type === 'movie' ? item.release_date : item.first_air_date;

    if (favoriteKeys.has(key)) {
      removeFavorite(item.id, item.media_type);
    } else {
      addFavorite({
        id: item.id,
        type: item.media_type,
        title,
        poster_path: item.poster_path,
        overview: item.overview,
        vote_average: item.vote_average,
        date: date || '',
      });
    }
  };

  const handleWatchedClick = (e: React.MouseEvent, item: NewReleaseMedia) => {
    e.preventDefault();
    e.stopPropagation();
    const key = `${item.media_type}-${item.id}`;
    const title = item.media_type === 'movie' ? item.title : item.name;

    if (watchedKeys.has(key)) {
      removeFromAlreadyWatched(item.id, item.media_type);
    } else {
      addToAlreadyWatched({
        id: item.id,
        type: item.media_type,
        title,
        poster_path: item.poster_path,
        addedAt: Date.now(),
      });
    }
  };

  const handleWatchlistClick = (e: React.MouseEvent, item: NewReleaseMedia) => {
    e.preventDefault();
    e.stopPropagation();
    const key = `${item.media_type}-${item.id}`;
    const title = item.media_type === 'movie' ? item.title : item.name;

    if (watchlistKeys.has(key)) {
      removeFromWatchlist(item.id, item.media_type);
    } else {
      addToWatchlist({
        id: item.id,
        type: item.media_type,
        title,
        poster_path: item.poster_path,
        addedAt: Date.now(),
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Category filter pills */}
      <div className="flex flex-wrap items-center gap-2">
        {CATEGORIES.map(({ id, label, icon: Icon }) => {
          const isActive = category === id;
          return (
            <Button
              key={id}
              size="sm"
              variant={isActive ? 'default' : 'outline'}
              onClick={() => setCategory(id)}
              className={`rounded-full gap-1.5 transition-all ${
                isActive
                  ? 'bg-[#007AFF] hover:bg-[#0062cc] text-white border-[#007AFF]'
                  : 'border-white/10 bg-white/5 text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </Button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-2xl bg-red-500/10 border border-red-500/20 px-5 py-4 text-red-400 text-sm flex items-center justify-between gap-4">
          <span>{error}</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              nextPageRef.current = 1;
              loadPage(category, 1, true);
            }}
          >
            Retry
          </Button>
        </div>
      )}

      {initialLoading ? (
        <SkeletonGrid count={12} />
      ) : visibleItems.length === 0 && !error ? (
        <div className="text-center py-16 text-gray-400 text-sm">
          No unwatched new releases found right now.
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
          {visibleItems.map((item) => {
            const key = `${item.media_type}-${item.id}`;
            const title = item.media_type === 'movie' ? item.title : item.name;
            const rawDate = item.media_type === 'movie' ? item.release_date : item.first_air_date;
            const dateLabel = formatDateLabel(rawDate);
            const imageUrl = getTMDBImageUrl(item.poster_path, 'w342');
            const isFav = favoriteKeys.has(key);
            const isWatched = watchedKeys.has(key);
            const inWatchlist = watchlistKeys.has(key);

            return (
              <div key={key} className="group h-full">
                <div className="relative h-full rounded-xl overflow-hidden bg-gradient-to-br from-gray-800 to-gray-900 shadow-lg hover:shadow-2xl transition-all duration-300 hover:-translate-y-2 cursor-pointer border border-gray-700/50 hover:border-gray-600 flex flex-col">
                  <Link
                    href={`/detail/${item.media_type}/${item.id}`}
                    className="absolute inset-0 z-10"
                    aria-label={`Open details for ${title}`}
                  />
                  <div className="relative aspect-[2/3] overflow-hidden bg-black/40">
                    {imageUrl ? (
                      <Image
                        src={imageUrl}
                        alt={title}
                        fill
                        className="object-cover group-hover:scale-110 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-muted-foreground text-sm">
                        No Image
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
                      <div className="bg-white/30 backdrop-blur-sm p-3 sm:p-4 rounded-full hover:bg-white/50 transition-all">
                        <svg className="w-6 h-6 sm:w-8 sm:h-8 text-white fill-white" viewBox="0 0 24 24">
                          <polygon points="5 3 19 12 5 21 5 3" />
                        </svg>
                      </div>
                    </div>

                    {/* Favorite Button */}
                    <Button
                      size="icon"
                      variant="ghost"
                      className="absolute top-2 right-2 sm:top-3 sm:right-3 h-8 w-8 sm:h-9 sm:w-9 bg-black/60 hover:bg-red-600/80 backdrop-blur-sm rounded-full transition-all duration-300 z-20"
                      onClick={(e) => handleFavoriteClick(e, item)}
                      title={isFav ? 'Remove from Favorites' : 'Add to Favorites'}
                    >
                      <Heart
                        className="w-4 h-4 sm:w-5 sm:h-5"
                        fill={isFav ? 'currentColor' : 'none'}
                        color={isFav ? '#ef4444' : 'white'}
                      />
                    </Button>

                    {/* Watchlist Button */}
                    <Button
                      size="icon"
                      variant="ghost"
                      className="absolute top-2 left-2 sm:top-3 sm:left-3 h-8 w-8 sm:h-9 sm:w-9 bg-black/60 hover:bg-purple-600/80 backdrop-blur-sm rounded-full transition-all duration-300 z-20"
                      onClick={(e) => handleWatchlistClick(e, item)}
                      title={inWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
                    >
                      <Bookmark
                        className="w-4 h-4 sm:w-5 sm:h-5"
                        fill={inWatchlist ? 'currentColor' : 'none'}
                        color={inWatchlist ? '#c084fc' : 'white'}
                      />
                    </Button>

                    {/* Watched Button */}
                    <Button
                      size="icon"
                      variant="ghost"
                      className="absolute top-2 left-11 sm:top-3 sm:left-14 h-8 w-8 sm:h-9 sm:w-9 bg-black/60 hover:bg-green-600/80 backdrop-blur-sm rounded-full transition-all duration-300 z-20"
                      onClick={(e) => handleWatchedClick(e, item)}
                      title={isWatched ? 'Remove from Watched' : 'Mark as Watched'}
                    >
                      <CheckCircle
                        className="w-4 h-4 sm:w-5 sm:h-5"
                        fill={isWatched ? 'currentColor' : 'none'}
                        color={isWatched ? '#22c55e' : 'white'}
                      />
                    </Button>

                    {/* Rating Badge */}
                    <div className="absolute bottom-2 left-2 sm:bottom-3 sm:left-3 bg-black/70 backdrop-blur-sm px-2 py-0.5 sm:py-1 rounded-lg flex items-center gap-1">
                      <span className="text-xs font-bold text-yellow-400">★</span>
                      <span className="text-xs font-semibold text-white">
                        {typeof item.vote_average === 'number' ? item.vote_average.toFixed(1) : '0.0'}
                      </span>
                    </div>

                    {/* New / Status Badge */}
                    {item.badge && (
                      <div className="absolute bottom-2 right-2 sm:bottom-3 sm:right-3 bg-emerald-600/85 backdrop-blur-sm px-2 py-0.5 rounded-lg">
                        <span className="text-[10px] sm:text-[11px] font-semibold text-white">{item.badge}</span>
                      </div>
                    )}
                  </div>

                  <div className="p-3 sm:p-4 flex-1 flex flex-col gap-2 sm:gap-3 bg-gradient-to-b from-black/40 to-black/80">
                    <h3 className="font-bold text-xs sm:text-sm leading-tight text-white line-clamp-2 group-hover:text-transparent group-hover:bg-gradient-to-r group-hover:from-blue-400 group-hover:to-cyan-300 group-hover:bg-clip-text transition-all duration-300">
                      {title}
                    </h3>
                    <div className="flex items-center justify-between gap-1 mt-auto pt-2 border-t border-gray-600/30">
                      <span className="text-[11px] sm:text-xs text-gray-400 font-medium truncate">{dateLabel || 'New'}</span>
                      <span
                        className={`text-[10px] sm:text-xs px-2 py-0.5 sm:py-1 rounded-full font-semibold shrink-0 ${
                          item.media_type === 'movie'
                            ? 'bg-blue-600/40 text-blue-300'
                            : 'bg-purple-600/40 text-purple-300'
                        }`}
                      >
                        {item.media_type === 'movie' ? 'Film' : 'Series'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div ref={observerTarget} className="py-8 flex justify-center">
        {loading && !initialLoading && (
          <div className="flex items-center gap-2 text-gray-400 text-sm">
            <svg
              className="animate-spin h-5 w-5 text-blue-400"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Loading more new releases...
          </div>
        )}
      </div>
    </div>
  );
}
