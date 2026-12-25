'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type { TMDBMovie } from '@/lib/tmdb';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { fetchPopularMovies } from '@/lib/api';
import { SkeletonGrid } from '@/components/skeletons';
import VirtualMediaGrid from '@/components/virtual-media-grid';
import MediaCard, { type MediaCardData } from '@/components/media-card';

interface AllMoviesSectionProps {
  initialMovies?: TMDBMovie[];
  initialNextPage?: number;
  initialHasMore?: boolean;
}

export default function AllMoviesSection({
  initialMovies = [],
  initialNextPage = 2,
  initialHasMore = true,
}: AllMoviesSectionProps) {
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

  const hasInitialData = initialMovies.length > 0;
  const [movies, setMovies] = useState<TMDBMovie[]>(initialMovies);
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
    () => new Set(favorites.filter((f) => f.type === 'movie').map((f) => f.id)),
    [favorites]
  );
  const watchedIds = useMemo(
    () =>
      new Set([
        ...alreadyWatched.filter((w) => w.type === 'movie').map((w) => w.id),
        ...watchHistory.filter((h) => h.type === 'movie').map((h) => h.id),
      ]),
    [alreadyWatched, watchHistory]
  );
  const watchlistIds = useMemo(
    () => new Set(watchlist.filter((w) => w.type === 'movie').map((w) => w.id)),
    [watchlist]
  );

  const moviesMapRef = useRef<Map<number, TMDBMovie>>(new Map());
  useEffect(() => {
    const map = new Map<number, TMDBMovie>();
    movies.forEach((m) => map.set(m.id, m));
    moviesMapRef.current = map;
  }, [movies]);

  const visibleMovies = useMemo(() => {
    const filtered = hydrated ? movies.filter((m) => !watchedIds.has(m.id)) : movies;
    return filtered.map<MediaCardData>((m) => ({
      id: m.id,
      media_type: 'movie',
      title: m.title,
      poster_path: m.poster_path,
      vote_average: m.vote_average,
      dateLabel: m.release_date?.slice(0, 4) || '',
    }));
  }, [movies, hydrated, watchedIds]);

  const fetchMovies = useCallback(async (pageNum: number) => {
    if (isFetching.current) return;
    isFetching.current = true;
    setLoading(true);
    try {
      const { results, nextPage, hasMore: moreAvailable } = await fetchPopularMovies(pageNum);
      nextPageRef.current = nextPage ?? pageNum + 1;
      if (moreAvailable === false || results.length === 0) {
        setHasMore(Boolean(moreAvailable));
      }
      if (results.length > 0) {
        setMovies((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          return [...prev, ...results.filter((m: TMDBMovie) => !existingIds.has(m.id))];
        });
      }
    } catch (err) {
      console.error('[AllMoviesSection] Failed to fetch movies:', err);
    } finally {
      setLoading(false);
      setInitialLoading(false);
      isFetching.current = false;
    }
  }, []);

  useEffect(() => {
    if (!hasInitialData) {
      fetchMovies(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLoadMore = useCallback(() => {
    fetchMovies(nextPageRef.current);
  }, [fetchMovies]);

  const handleToggleFavorite = useCallback(
    (id: number) => {
      const item = moviesMapRef.current.get(id);
      if (!item) return;
      if (favoriteIds.has(id)) {
        removeFavorite(id, 'movie');
      } else {
        addFavorite({
          id: item.id,
          type: 'movie',
          title: item.title,
          poster_path: item.poster_path,
          overview: item.overview,
          vote_average: item.vote_average,
          date: item.release_date,
        });
      }
    },
    [favoriteIds, addFavorite, removeFavorite]
  );

  const handleToggleWatched = useCallback(
    (id: number) => {
      const item = moviesMapRef.current.get(id);
      if (!item) return;
      if (watchedIds.has(id)) {
        removeFromAlreadyWatched(id, 'movie');
      } else {
        addToAlreadyWatched({
          id: item.id,
          type: 'movie',
          title: item.title,
          poster_path: item.poster_path,
          addedAt: Date.now(),
        });
      }
    },
    [watchedIds, addToAlreadyWatched, removeFromAlreadyWatched]
  );

  const handleToggleWatchlist = useCallback(
    (id: number) => {
      const item = moviesMapRef.current.get(id);
      if (!item) return;
      if (watchlistIds.has(id)) {
        removeFromWatchlist(id, 'movie');
      } else {
        addToWatchlist({
          id: item.id,
          type: 'movie',
          title: item.title,
          poster_path: item.poster_path,
          addedAt: Date.now(),
        });
      }
    },
    [watchlistIds, addToWatchlist, removeFromWatchlist]
  );

  const getItemKey = useCallback((item: MediaCardData) => `movie-${item.id}`, []);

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
          items={visibleMovies}
          getItemKey={getItemKey}
          renderItem={renderCard}
          hasMore={hasMore}
          loading={loading}
          onEndReached={handleLoadMore}
          resetKey="all-movies"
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
            Loading more movies...
          </div>
        )}
      </div>
    </>
  );
}
