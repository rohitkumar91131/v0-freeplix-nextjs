'use client';

import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import type { TMDBMovie, TMDBTVShow, TMDBPersonSummary } from '@/lib/tmdb';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import VirtualMediaGrid from '@/components/virtual-media-grid';
import MediaCard, { type MediaCardData } from '@/components/media-card';
import LazyPosterImage from '@/components/lazy-poster-image';
import { Users } from '@/components/icons';

interface SearchResultsProps {
  results: (TMDBMovie | TMDBTVShow)[];
  people?: TMDBPersonSummary[];
}

export default function SearchResults({ results, people = [] }: SearchResultsProps) {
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

  if (cardItems.length === 0 && people.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground text-lg">No results found</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {people.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-400" />
            Actors &amp; People ({people.length})
          </h3>
          <div className="flex gap-3 sm:gap-4 overflow-x-auto pb-2 snap-x">
            {people.slice(0, 12).map((person) => (
              <Link
                key={person.id}
                href={`/person/${person.id}`}
                className="group shrink-0 w-28 sm:w-36 snap-start rounded-xl overflow-hidden border border-white/10 bg-zinc-900/70 hover:border-blue-500/50 transition-transform duration-200 hover:-translate-y-1 text-center media-card-contain"
              >
                <div className="aspect-[2/3] w-full overflow-hidden bg-zinc-900">
                  <LazyPosterImage posterPath={person.profile_path} alt={person.name} />
                </div>
                <div className="p-2">
                  <p className="text-xs font-semibold line-clamp-1 group-hover:text-blue-400">
                    {person.name}
                  </p>
                  {person.known_for_department && (
                    <p className="text-[11px] text-muted-foreground line-clamp-1">
                      {person.known_for_department}
                    </p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {cardItems.length > 0 && (
        <section className="space-y-3">
          {people.length > 0 && (
            <h3 className="text-lg font-bold">Movies &amp; Shows ({cardItems.length})</h3>
          )}
          <VirtualMediaGrid
            items={cardItems}
            getItemKey={getItemKey}
            renderItem={renderCard}
            resetKey={`search-${cardItems.length}-${cardItems[0]?.id ?? 0}`}
          />
        </section>
      )}
    </div>
  );
}
