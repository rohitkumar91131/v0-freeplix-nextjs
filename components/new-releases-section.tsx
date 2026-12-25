'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import gsap from 'gsap';
import type { TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { fetchNewReleases, NewReleaseCategory } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Flame, Film, Tv, CalendarClock, Radio } from '@/components/icons';
import { SkeletonGrid } from '@/components/skeletons';
import VirtualMediaGrid from '@/components/virtual-media-grid';
import MediaCard, { type MediaCardData } from '@/components/media-card';

type NewReleaseMedia =
  | (TMDBMovie & { media_type: 'movie'; badge?: string })
  | (TMDBTVShow & { media_type: 'tv'; badge?: string });

const CATEGORIES: Array<{
  id: NewReleaseCategory;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'all', label: 'All New', icon: Flame },
  { id: 'movies', label: 'New Movies', icon: Film },
  { id: 'shows', label: 'New Shows', icon: Tv },
  { id: 'airing-today', label: 'Airing Today', icon: Radio },
  { id: 'upcoming', label: 'Upcoming', icon: CalendarClock },
];

function formatDateLabel(dateStr?: string): string {
  if (!dateStr) return 'New';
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

  const isFetching = useRef(false);
  const nextPageRef = useRef(hasInitialData ? initialNextPage : 1);
  const requestIdRef = useRef(0);
  const skippedInitialFetchRef = useRef(hasInitialData);
  const gridWrapperRef = useRef<HTMLDivElement>(null);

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

  const itemsMapRef = useRef<Map<string, NewReleaseMedia>>(new Map());
  useEffect(() => {
    const map = new Map<string, NewReleaseMedia>();
    items.forEach((item) => map.set(`${item.media_type}-${item.id}`, item));
    itemsMapRef.current = map;
  }, [items]);

  const visibleItems = useMemo(() => {
    const filtered = hydrated
      ? items.filter((item) => !watchedKeys.has(`${item.media_type}-${item.id}`))
      : items;
    return filtered.map<MediaCardData>((item) => ({
      id: item.id,
      media_type: item.media_type,
      title: item.media_type === 'movie' ? item.title : item.name,
      poster_path: item.poster_path,
      vote_average: item.vote_average,
      dateLabel: formatDateLabel(
        item.media_type === 'movie' ? item.release_date : item.first_air_date
      ),
      badge: item.badge,
    }));
  }, [items, hydrated, watchedKeys]);

  const loadPage = useCallback(
    async (targetCategory: NewReleaseCategory, pageNum: number, replace = false) => {
      if (isFetching.current && !replace) return;

      const currentRequestId = ++requestIdRef.current;
      isFetching.current = true;
      setLoading(true);
      if (replace) {
        setInitialLoading(true);
        setError('');
      }

      try {
        const { results, hasMore: moreAvailable, nextPage } = await fetchNewReleases(
          targetCategory,
          pageNum
        );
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
    },
    []
  );

  useEffect(() => {
    if (skippedInitialFetchRef.current && category === 'all') {
      skippedInitialFetchRef.current = false;
      return;
    }
    nextPageRef.current = 1;
    setItems([]);
    setHasMore(true);
    loadPage(category, 1, true);

    if (
      gridWrapperRef.current &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      gsap.fromTo(
        gridWrapperRef.current,
        { opacity: 0.4, y: 8 },
        { opacity: 1, y: 0, duration: 0.28, ease: 'power2.out', clearProps: 'transform,opacity' }
      );
    }
  }, [category, loadPage]);

  const handleLoadMore = useCallback(() => {
    loadPage(category, nextPageRef.current, false);
  }, [category, loadPage]);

  const handleToggleFavorite = useCallback(
    (id: number, type: 'movie' | 'tv') => {
      const key = `${type}-${id}`;
      const item = itemsMapRef.current.get(key);
      if (!item) return;
      if (favoriteKeys.has(key)) {
        removeFavorite(id, type);
      } else {
        addFavorite({
          id,
          type,
          title: item.media_type === 'movie' ? item.title : item.name,
          poster_path: item.poster_path,
          overview: item.overview,
          vote_average: item.vote_average,
          date: (item.media_type === 'movie' ? item.release_date : item.first_air_date) || '',
        });
      }
    },
    [favoriteKeys, addFavorite, removeFavorite]
  );

  const handleToggleWatched = useCallback(
    (id: number, type: 'movie' | 'tv') => {
      const key = `${type}-${id}`;
      const item = itemsMapRef.current.get(key);
      if (!item) return;
      if (watchedKeys.has(key)) {
        removeFromAlreadyWatched(id, type);
      } else {
        addToAlreadyWatched({
          id,
          type,
          title: item.media_type === 'movie' ? item.title : item.name,
          poster_path: item.poster_path,
          addedAt: Date.now(),
        });
      }
    },
    [watchedKeys, addToAlreadyWatched, removeFromAlreadyWatched]
  );

  const handleToggleWatchlist = useCallback(
    (id: number, type: 'movie' | 'tv') => {
      const key = `${type}-${id}`;
      const item = itemsMapRef.current.get(key);
      if (!item) return;
      if (watchlistKeys.has(key)) {
        removeFromWatchlist(id, type);
      } else {
        addToWatchlist({
          id,
          type,
          title: item.media_type === 'movie' ? item.title : item.name,
          poster_path: item.poster_path,
          addedAt: Date.now(),
        });
      }
    },
    [watchlistKeys, addToWatchlist, removeFromWatchlist]
  );

  const getItemKey = useCallback((item: MediaCardData) => `${item.media_type}-${item.id}`, []);

  const renderCard = useCallback(
    (item: MediaCardData, index: number) => {
      const key = `${item.media_type}-${item.id}`;
      return (
        <MediaCard
          item={item}
          isFav={favoriteKeys.has(key)}
          isWatched={watchedKeys.has(key)}
          inWatchlist={watchlistKeys.has(key)}
          priority={index < 4}
          onToggleFavorite={handleToggleFavorite}
          onToggleWatched={handleToggleWatched}
          onToggleWatchlist={handleToggleWatchlist}
        />
      );
    },
    [
      favoriteKeys,
      watchedKeys,
      watchlistKeys,
      handleToggleFavorite,
      handleToggleWatched,
      handleToggleWatchlist,
    ]
  );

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
              className={`rounded-full gap-1.5 transition-colors ${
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

      <div ref={gridWrapperRef}>
        {initialLoading ? (
          <SkeletonGrid count={12} />
        ) : visibleItems.length === 0 && !error ? (
          <div className="text-center py-16 text-gray-400 text-sm">
            No unwatched new releases found right now.
          </div>
        ) : (
          <VirtualMediaGrid
            items={visibleItems}
            getItemKey={getItemKey}
            renderItem={renderCard}
            hasMore={hasMore}
            loading={loading}
            onEndReached={handleLoadMore}
            resetKey={`new-${category}`}
          />
        )}
      </div>

      <div className="py-6 flex justify-center min-h-[48px]">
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
