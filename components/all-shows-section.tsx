'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type { TMDBTVShow } from '@/lib/tmdb';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { fetchPopularTVShows } from '@/lib/api';
import { SkeletonGrid } from '@/components/skeletons';
import VirtualMediaGrid from '@/components/virtual-media-grid';
import MediaCard, { type MediaCardData } from '@/components/media-card';

interface AllShowsSectionProps {
  initialShows?: TMDBTVShow[];
  initialNextPage?: number;
  initialHasMore?: boolean;
}

export default function AllShowsSection({
  initialShows = [],
  initialNextPage = 2,
  initialHasMore = true,
}: AllShowsSectionProps) {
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

  const hasInitialData = initialShows.length > 0;
  const [shows, setShows] = useState<TMDBTVShow[]>(initialShows);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(!hasInitialData);
  const [hydrated, setHydrated] = useState(false);

  const isFetching = useRef(false);
  const nextPageRef = useRef(hasInitialData ? initialNextPage : 1);

  useEffect(() => {
    setHydrated(true);
  }, []);

  const favoriteIds = useMemo(
    () => new Set(favorites.filter((f) => f.type === 'tv').map((f) => f.id)),
    [favorites]
  );
  const watchedIds = useMemo(
    () =>
      new Set([
        ...alreadyWatched.filter((w) => w.type === 'tv').map((w) => w.id),
        ...watchHistory.filter((h) => h.type === 'tv').map((h) => h.id),
      ]),
    [alreadyWatched, watchHistory]
  );
  const watchlistIds = useMemo(
    () => new Set(watchlist.filter((w) => w.type === 'tv').map((w) => w.id)),
    [watchlist]
  );

  const showsMapRef = useRef<Map<number, TMDBTVShow>>(new Map());
  useEffect(() => {
    const map = new Map<number, TMDBTVShow>();
    shows.forEach((s) => map.set(s.id, s));
    showsMapRef.current = map;
  }, [shows]);

  const visibleShows = useMemo(() => {
    const filtered = hydrated ? shows.filter((s) => !watchedIds.has(s.id)) : shows;
    return filtered.map<MediaCardData>((s) => ({
      id: s.id,
      media_type: 'tv',
      title: s.name,
      poster_path: s.poster_path,
      vote_average: s.vote_average,
      dateLabel: s.first_air_date?.slice(0, 4) || '',
    }));
  }, [shows, hydrated, watchedIds]);

  const fetchShows = useCallback(async (pageNum: number) => {
    if (isFetching.current) return;
    isFetching.current = true;
    setLoading(true);
    try {
      const { results, nextPage, hasMore: moreAvailable } = await fetchPopularTVShows(pageNum);
      nextPageRef.current = nextPage ?? pageNum + 1;
      if (moreAvailable === false || results.length === 0) {
        setHasMore(Boolean(moreAvailable));
      }
      if (results.length > 0) {
        setShows((prev) => {
          const existingIds = new Set(prev.map((s) => s.id));
          return [...prev, ...results.filter((s: TMDBTVShow) => !existingIds.has(s.id))];
        });
      }
    } catch (err) {
      console.error('[AllShowsSection] Failed to fetch shows:', err);
    } finally {
      setLoading(false);
      setInitialLoading(false);
      isFetching.current = false;
    }
  }, []);

  useEffect(() => {
    if (!hasInitialData) {
      fetchShows(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLoadMore = useCallback(() => {
    fetchShows(nextPageRef.current);
  }, [fetchShows]);

  const handleToggleFavorite = useCallback(
    (id: number) => {
      const item = showsMapRef.current.get(id);
      if (!item) return;
      if (favoriteIds.has(id)) {
        removeFavorite(id, 'tv');
      } else {
        addFavorite({
          id: item.id,
          type: 'tv',
          title: item.name,
          poster_path: item.poster_path,
          overview: item.overview,
          vote_average: item.vote_average,
          date: item.first_air_date,
        });
      }
    },
    [favoriteIds, addFavorite, removeFavorite]
  );

  const handleToggleWatched = useCallback(
    (id: number) => {
      const item = showsMapRef.current.get(id);
      if (!item) return;
      if (watchedIds.has(id)) {
        removeFromAlreadyWatched(id, 'tv');
      } else {
        addToAlreadyWatched({
          id: item.id,
          type: 'tv',
          title: item.name,
          poster_path: item.poster_path,
          addedAt: Date.now(),
        });
      }
    },
    [watchedIds, addToAlreadyWatched, removeFromAlreadyWatched]
  );

  const handleToggleWatchlist = useCallback(
    (id: number) => {
      const item = showsMapRef.current.get(id);
      if (!item) return;
      if (watchlistIds.has(id)) {
        removeFromWatchlist(id, 'tv');
      } else {
        addToWatchlist({
          id: item.id,
          type: 'tv',
          title: item.name,
          poster_path: item.poster_path,
          addedAt: Date.now(),
        });
      }
    },
    [watchlistIds, addToWatchlist, removeFromWatchlist]
  );

  const getItemKey = useCallback((item: MediaCardData) => `tv-${item.id}`, []);

  const renderCard = useCallback(
    (item: MediaCardData, index: number) => (
      <MediaCard
        item={item}
        isFav={favoriteIds.has(item.id)}
        isWatched={watchedIds.has(item.id)}
        inWatchlist={watchlistIds.has(item.id)}
        priority={index < 4}
        onToggleFavorite={handleToggleFavorite}
        onToggleWatched={handleToggleWatched}
        onToggleWatchlist={handleToggleWatchlist}
      />
    ),
    [
      favoriteIds,
      watchedIds,
      watchlistIds,
      handleToggleFavorite,
      handleToggleWatched,
      handleToggleWatchlist,
    ]
  );

  return (
    <>
      {initialLoading ? (
        <SkeletonGrid count={12} />
      ) : (
        <VirtualMediaGrid
          items={visibleShows}
          getItemKey={getItemKey}
          renderItem={renderCard}
          hasMore={hasMore}
          loading={loading}
          onEndReached={handleLoadMore}
          resetKey="all-shows"
        />
      )}
      <div className="py-6 flex justify-center min-h-[48px]">
        {loading && !initialLoading && (
          <div className="flex items-center gap-2 text-gray-400 text-sm">
            <svg
              className="animate-spin h-5 w-5 text-purple-400"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Loading more shows...
          </div>
        )}
      </div>
    </>
  );
}
