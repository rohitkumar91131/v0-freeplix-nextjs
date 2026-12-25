'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type { TMDBTVShow } from '@/lib/tmdb';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { fetchDiscoverMedia, type BrowseMode } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { SkeletonGrid } from '@/components/skeletons';
import VirtualMediaGrid from '@/components/virtual-media-grid';
import MediaCard, { type MediaCardData } from '@/components/media-card';
import { Flame, Star, TrendingUp } from '@/components/icons';

const SHOW_MODES: Array<{
  id: BrowseMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'popular', label: 'Popular', icon: Flame },
  { id: 'top_rated', label: 'Top Rated', icon: Star },
  { id: 'trending', label: 'Trending', icon: TrendingUp },
];

const TV_GENRES = [
  { id: 0, label: 'All Genres' },
  { id: 10759, label: 'Action & Adventure' },
  { id: 35, label: 'Comedy' },
  { id: 18, label: 'Drama' },
  { id: 10765, label: 'Sci-Fi & Fantasy' },
  { id: 80, label: 'Crime' },
  { id: 9648, label: 'Mystery' },
  { id: 16, label: 'Animation / Anime' },
  { id: 99, label: 'Documentary' },
];

const LANGUAGES = [
  { code: '', label: 'All Languages' },
  { code: 'hi', label: 'Hindi' },
  { code: 'en', label: 'English' },
  { code: 'ko', label: 'Korean' },
  { code: 'ja', label: 'Japanese' },
  { code: 'es', label: 'Spanish' },
];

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
  const [mode, setMode] = useState<BrowseMode>('popular');
  const [genreId, setGenreId] = useState<number>(0);
  const [language, setLanguage] = useState<string>('');
  const [shows, setShows] = useState<TMDBTVShow[]>(initialShows);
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

  const loadShows = useCallback(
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
          type: 'tv',
          mode: targetMode,
          genreId: targetGenre || null,
          language: targetLang || null,
          page: pageNum,
        });
        if (reqId !== requestIdRef.current) return;

        nextPageRef.current = nextPage ?? pageNum + 1;
        setHasMore(Boolean(moreAvailable));
        setShows((prev) => {
          if (replace) return results as TMDBTVShow[];
          const existingIds = new Set(prev.map((s) => s.id));
          return [...prev, ...(results as TMDBTVShow[]).filter((s) => !existingIds.has(s.id))];
        });
      } catch (err) {
        console.error('[AllShowsSection] Failed to fetch shows:', err);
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
    setShows([]);
    setHasMore(true);
    loadShows(mode, genreId, language, 1, true);
  }, [mode, genreId, language, loadShows]);

  const handleLoadMore = useCallback(() => {
    loadShows(mode, genreId, language, nextPageRef.current, false);
  }, [mode, genreId, language, loadShows]);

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
    <div className="space-y-5">
      {/* Mode + Genre + Language Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {SHOW_MODES.map(({ id, label, icon: Icon }) => {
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
            aria-label="Filter shows by genre"
            value={genreId}
            onChange={(e) => setGenreId(Number(e.target.value))}
            className="h-8 rounded-full bg-zinc-900 border border-white/15 px-3 text-xs text-white focus:outline-none focus:border-blue-500"
          >
            {TV_GENRES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter shows by language"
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
      ) : visibleShows.length === 0 ? (
        <div className="text-center py-14 text-gray-400 text-sm">
          No unwatched shows found for these filters.
        </div>
      ) : (
        <VirtualMediaGrid
          items={visibleShows}
          getItemKey={getItemKey}
          renderItem={renderCard}
          hasMore={hasMore}
          loading={loading}
          onEndReached={handleLoadMore}
          resetKey={`shows-${mode}-${genreId}-${language}`}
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
    </div>
  );
}
