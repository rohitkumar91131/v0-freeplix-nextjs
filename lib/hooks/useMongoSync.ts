'use client';

import { useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import {
  useAppStore,
  type AlreadyWatchedItem,
  type CurrentlyWatchingItem,
  type FavoriteItem,
  type UpcomingPlanItem,
  type WatchHistoryItem,
  type WatchlistItem,
} from '@/lib/store';
import {
  getPendingAdditions,
  getPendingWatchlistOrder,
  isRecentlyRemoved,
  mediaSyncKey,
  searchSyncKey,
  type SyncCollection,
} from '@/lib/sync-guard';
import { sortWatchlistItems } from '@/lib/watchlist-order';

function mergeAuthoritativeMedia<T extends { id: number; type: 'movie' | 'tv' }>(
  collection: SyncCollection,
  serverItems: T[],
  fetchStartedAt: number
): T[] {
  const seen = new Set<string>();
  const result: T[] = [];

  // Put locally added in-flight items first
  for (const item of getPendingAdditions<T>(collection)) {
    const key = mediaSyncKey(item.id, item.type);
    if (seen.has(key) || isRecentlyRemoved(collection, key, fetchStartedAt)) continue;
    seen.add(key);
    result.push(item);
  }

  // Then include authoritative MongoDB items (excluding anything deleted during this session)
  for (const item of serverItems) {
    if (item?.id == null || (item?.type !== 'movie' && item?.type !== 'tv')) continue;
    const key = mediaSyncKey(item.id, item.type);
    if (seen.has(key) || isRecentlyRemoved(collection, key, fetchStartedAt)) continue;
    seen.add(key);
    result.push(item);
  }

  return result;
}

function mergeAuthoritativeSearch(
  serverItems: { query: string; searchedAt: number }[],
  fetchStartedAt: number
) {
  const seen = new Set<string>();
  const result: { query: string; searchedAt: number }[] = [];

  for (const item of getPendingAdditions<{ query: string; searchedAt: number }>('searchHistory')) {
    const key = searchSyncKey(item.query);
    if (!key || seen.has(key) || isRecentlyRemoved('searchHistory', key, fetchStartedAt)) continue;
    seen.add(key);
    result.push(item);
  }

  for (const item of serverItems) {
    if (!item?.query) continue;
    const key = searchSyncKey(item.query);
    if (!key || seen.has(key) || isRecentlyRemoved('searchHistory', key, fetchStartedAt)) continue;
    seen.add(key);
    result.push(item);
  }

  return result.slice(0, 20);
}

export function useMongoSync() {
  const { data: session, status } = useSession();
  const loadedEmailRef = useRef<string | null>(null);

  // Authoritatively hydrate from MongoDB when the user is signed in.
  // Individual add/remove/clear mutations are persisted immediately via useBackendActions
  // (/api/user/{favorites,watchlist,watched,history,watching,search-history}), so we do NOT run a
  // destructive debounced full-overwrite loop that can resurrect deleted items.
  useEffect(() => {
    const email = session?.user?.email;
    if (status !== 'authenticated' || !email) {
      if (status === 'unauthenticated') {
        loadedEmailRef.current = null;
        useAppStore.getState().setMongoSynced(false);
      }
      return;
    }

    if (loadedEmailRef.current === email) return;
    loadedEmailRef.current = email;

    let cancelled = false;
    const fetchStartedAt = Date.now();

    const loadFromMongo = async () => {
      try {
        const response = await fetch('/api/user/data', { cache: 'no-store' });
        if (!response.ok || cancelled) return;
        const data = await response.json();
        if (cancelled) return;

        const serverFavs: FavoriteItem[] = Array.isArray(data.favorites) ? data.favorites : [];
        const serverHistory: WatchHistoryItem[] = Array.isArray(data.watchHistory) ? data.watchHistory : [];
        const serverWatching: CurrentlyWatchingItem[] = Array.isArray(data.currentlyWatching)
          ? data.currentlyWatching
          : [];
        const serverWatched: AlreadyWatchedItem[] = Array.isArray(data.alreadyWatched) ? data.alreadyWatched : [];
        const serverWatchlist: WatchlistItem[] = Array.isArray(data.watchlist)
          ? sortWatchlistItems(data.watchlist)
          : [];
        const serverUpcoming: UpcomingPlanItem[] = Array.isArray(data.upcomingPlans)
          ? data.upcomingPlans
          : [];
        const serverSearch = Array.isArray(data.searchHistory) ? data.searchHistory : [];

        const favorites = mergeAuthoritativeMedia<FavoriteItem>('favorites', serverFavs, fetchStartedAt);
        const watchHistory = mergeAuthoritativeMedia<WatchHistoryItem>('watchHistory', serverHistory, fetchStartedAt);
        const alreadyWatched = mergeAuthoritativeMedia<AlreadyWatchedItem>('alreadyWatched', serverWatched, fetchStartedAt);
        const rawWatching = mergeAuthoritativeMedia<CurrentlyWatchingItem>(
          'currentlyWatching',
          serverWatching,
          fetchStartedAt
        );
        const rawWatchlist = mergeAuthoritativeMedia<WatchlistItem>('watchlist', serverWatchlist, fetchStartedAt);
        const rawUpcoming = mergeAuthoritativeMedia<UpcomingPlanItem>(
          'upcomingPlans',
          serverUpcoming,
          fetchStartedAt
        );
        const searchHistory = mergeAuthoritativeSearch(serverSearch, fetchStartedAt);

        // Enforce strict mutual exclusivity between alreadyWatched and watchlist/currentlyWatching/upcomingPlans
        const watchedKeys = new Set(
          alreadyWatched.map((item) => mediaSyncKey(item.id, item.type))
        );
        const currentlyWatching = rawWatching.filter(
          (item) => !watchedKeys.has(mediaSyncKey(item.id, item.type))
        );
        let watchlist = rawWatchlist.filter(
          (item) => !watchedKeys.has(mediaSyncKey(item.id, item.type))
        );
        const upcomingPlans = rawUpcoming.filter(
          (item) => !watchedKeys.has(mediaSyncKey(item.id, item.type))
        );

        const pendingOrder = getPendingWatchlistOrder(fetchStartedAt);
        if (pendingOrder && pendingOrder.length > 0) {
          const rankMap = new Map(pendingOrder.map((key, idx) => [key, idx]));
          watchlist = [...watchlist].sort((a, b) => {
            const aRank = rankMap.get(mediaSyncKey(a.id, a.type));
            const bRank = rankMap.get(mediaSyncKey(b.id, b.type));
            if (aRank !== undefined && bRank !== undefined) return aRank - bRank;
            if (aRank !== undefined) return -1;
            if (bRank !== undefined) return 1;
            return 0;
          });
        }

        useAppStore.getState().hydrateFromServer({
          favorites,
          watchHistory,
          currentlyWatching,
          alreadyWatched,
          watchlist,
          upcomingPlans,
          searchHistory,
        });
      } catch (error) {
        console.error('[freeplix] Failed to load user data from MongoDB:', error);
        loadedEmailRef.current = null;
      }
    };

    loadFromMongo();

    return () => {
      cancelled = true;
    };
  }, [status, session?.user?.email]);
}
