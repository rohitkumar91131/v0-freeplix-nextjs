'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type { TMDBMovie } from '@/lib/tmdb';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { fetchDiscoverMedia, type BrowseMode } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { SkeletonGrid } from '@/components/skeletons';
import VirtualMediaGrid from '@/components/virtual-media-grid';
import MediaCard, { type MediaCardData } from '@/components/media-card';
import { Flame, Star, TrendingUp } from '@/components/icons';

const MOVIE_MODES: Array<{
  id: BrowseMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'popular', label: 'Popular', icon: Flame },
  { id: 'top_rated', label: 'Top Rated', icon: Star },
  { id: 'trending', label: 'Trending', icon: TrendingUp },
];

const MOVIE_GENRES = [
  { id: 0, label: 'All Genres' },
  { id: 28, label: 'Action' },
  { id: 35, label: 'Comedy' },
  { id: 18, label: 'Drama' },
  { id: 878, label: 'Sci-Fi' },
  { id: 53, label: 'Thriller' },
  { id: 27, label: 'Horror' },
  { id: 16, label: 'Animation' },
  { id: 10749, label: 'Romance' },
  { id: 80, label: 'Crime' },
  { id: 12, label: 'Adventure' },
];

const LANGUAGES = [
  { code: '', label: 'All Languages' },
  { code: 'hi', label: 'Hindi' },
  { code: 'en', label: 'English' },
  { code: 'ko', label: 'Korean' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ta', label: 'Tamil' },
  { code: 'te', label: 'Telugu' },
];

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
  const [mode, setMode] = useState<BrowseMode>('popular');
  const [genreId, setGenreId] = useState<number>(0);
  const [language, setLanguage] = useState<string>('');
  const [movies, setMovies] = useState<TMDBMovie[]>(initialMovies);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(!hasInitialData);
  const [hydrated, setHydrated] = useState(false);

  const isFetching = useRef(false);
  const nextPageRef = useRef(hasInitialData ? initialNextPage : 1);
  const requestIdRef = useRef(0);
  const skippedInitialFetchRef = useRef(hasInitialData);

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

  const loadMovies = useCallback(
    async (
      targetMode: BrowseMode,
      targetGenre: number,
      targetLang: string,
      pageNum: number,
      replace = false
    ) => {
      if (isFetching.current && !replace) return;
      const reqId = ++requestIdRef.current;
      isFetching.current = true;
      setLoading(true);
      if (replace) setInitialLoading(true);

      try {
        const { results, nextPage, hasMore: moreAvailable } = await fetchDiscoverMedia({
          type: 'movie',
          mode: targetMode,
          genreId: targetGenre || null,
          language: targetLang || null,
          page: pageNum,
        });
        if (reqId !== requestIdRef.current) return;

        nextPageRef.current = nextPage ?? pageNum + 1;
        setHasMore(Boolean(moreAvailable));
        setMovies((prev) => {
          if (replace) return results as TMDBMovie[];
          const existingIds = new Set(prev.map((m) => m.id));
          return [...prev, ...(results as TMDBMovie[]).filter((m) => !existingIds.has(m.id))];
        });
      } catch (err) {
        console.error('[AllMoviesSection] Failed to fetch movies:', err);
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
          setInitialLoading(false);
          isFetching.current = false;
        }
      }
    },
    []
  );

  useEffect(() => {
    if (skippedInitialFetchRef.current && mode === 'popular' && genreId === 0 && language === '') {
      skippedInitialFetchRef.current = false;
      return;
    }
    nextPageRef.current = 1;
    setMovies([]);
    setHasMore(true);
    loadMovies(mode, genreId, language, 1, true);
  }, [mode, genreId, language, loadMovies]);

  const handleLoadMore = useCallback(() => {
    loadMovies(mode, genreId, language, nextPageRef.current, false);
  }, [mode, genreId, language, loadMovies]);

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
    <div className="space-y-5">
      {/* Mode + Genre + Language Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {MOVIE_MODES.map(({ id, label, icon: Icon }) => {
            const isActive = mode === id;
            return (
              <Button
                key={id}
                size="sm"
                variant={isActive ? 'default' : 'outline'}
                onClick={() => setMode(id)}
                className={`rounded-full gap-1.5 ${
                  isActive
                    ? 'bg-[#007AFF] hover:bg-[#0062cc] text-white border-[#007AFF]'
                    : 'border-white/10 bg-white/5 text-white/75 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </Button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter movies by genre"
            value={genreId}
            onChange={(e) => setGenreId(Number(e.target.value))}
            className="h-8 rounded-full bg-zinc-900 border border-white/15 px-3 text-xs text-white focus:outline-none focus:border-blue-500"
          >
            {MOVIE_GENRES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter movies by language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="h-8 rounded-full bg-zinc-900 border border-white/15 px-3 text-xs text-white focus:outline-none focus:border-blue-500"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code || 'all'} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {initialLoading ? (
        <SkeletonGrid count={12} />
      ) : visibleMovies.length === 0 ? (
        <div className="text-center py-14 text-gray-400 text-sm">
          No unwatched movies found for these filters.
        </div>
      ) : (
        <VirtualMediaGrid
          items={visibleMovies}
          getItemKey={getItemKey}
          renderItem={renderCard}
          hasMore={hasMore}
          loading={loading}
          onEndReached={handleLoadMore}
          resetKey={`movies-${mode}-${genreId}-${language}`}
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
    </div>
  );
}
