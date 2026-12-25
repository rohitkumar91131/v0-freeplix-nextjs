'use client';

import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import type { TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import VirtualMediaGrid from '@/components/virtual-media-grid';
import MediaCard, { type MediaCardData } from '@/components/media-card';

interface SearchResultsProps {
  results: (TMDBMovie | TMDBTVShow)[];
}

export default function SearchResults({ results }: SearchResultsProps) {
  const {
    favorites,
    alreadyWatched,
    watchlist,
    addFavorite,
    removeFavorite,
    addToAlreadyWatched,
    removeFromAlreadyWatched,
    addToWatchlist,
    removeFromWatchlist,
  } = useBackendActions();

  const favoriteKeys = useMemo(
    () => new Set(favorites.map((f) => `${f.type}-${f.id}`)),
    [favorites]
  );
  const watchedKeys = useMemo(
    () => new Set(alreadyWatched.map((w) => `${w.type}-${w.id}`)),
    [alreadyWatched]
  );
  const watchlistKeys = useMemo(
    () => new Set(watchlist.map((w) => `${w.type}-${w.id}`)),
    [watchlist]
  );

  const resultsMapRef = useRef<Map<string, TMDBMovie | TMDBTVShow>>(new Map());
  useEffect(() => {
    const map = new Map<string, TMDBMovie | TMDBTVShow>();
    results.forEach((item) => {
      const type = 'title' in item ? 'movie' : 'tv';
      map.set(`${type}-${item.id}`, item);
    });
    resultsMapRef.current = map;
  }, [results]);

  const cardItems = useMemo<MediaCardData[]>(() => {
    const seen = new Set<string>();
    const list: MediaCardData[] = [];
    for (const item of results) {
      const media_type: 'movie' | 'tv' = 'title' in item ? 'movie' : 'tv';
      const key = `${media_type}-${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        id: item.id,
        media_type,
        title: 'title' in item ? item.title : item.name,
        poster_path: item.poster_path,
        vote_average: item.vote_average,
        dateLabel: ('release_date' in item ? item.release_date : item.first_air_date)?.slice(0, 4) || '',
      });
    }
    return list;
  }, [results]);

  const handleToggleFavorite = useCallback(
    (id: number, type: 'movie' | 'tv') => {
      const key = `${type}-${id}`;
      const item = resultsMapRef.current.get(key);
      if (!item) return;
      if (favoriteKeys.has(key)) {
        removeFavorite(id, type);
      } else {
        addFavorite({
          id,
          type,
          title: 'title' in item ? item.title : item.name,
          poster_path: item.poster_path,
          overview: item.overview,
          vote_average: item.vote_average,
          date: ('release_date' in item ? item.release_date : item.first_air_date) || '',
        });
      }
    },
    [favoriteKeys, addFavorite, removeFavorite]
  );

  const handleToggleWatched = useCallback(
    (id: number, type: 'movie' | 'tv') => {
      const key = `${type}-${id}`;
      const item = resultsMapRef.current.get(key);
      if (!item) return;
      if (watchedKeys.has(key)) {
        removeFromAlreadyWatched(id, type);
      } else {
        addToAlreadyWatched({
          id,
          type,
          title: 'title' in item ? item.title : item.name,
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
      const item = resultsMapRef.current.get(key);
      if (!item) return;
      if (watchlistKeys.has(key)) {
        removeFromWatchlist(id, type);
      } else {
        addToWatchlist({
          id,
          type,
          title: 'title' in item ? item.title : item.name,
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

  if (cardItems.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground text-lg">No results found</p>
      </div>
    );
  }

  return (
    <VirtualMediaGrid
      items={cardItems}
      getItemKey={getItemKey}
      renderItem={renderCard}
      resetKey={`search-${cardItems.length}-${cardItems[0]?.id ?? 0}`}
    />
  );
}
