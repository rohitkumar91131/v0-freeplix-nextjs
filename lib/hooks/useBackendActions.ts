'use client';

import { useSession } from 'next-auth/react';
import { useAppStore, type WatchlistItem } from '@/lib/store';
import {
  apiFavorite,
  apiHistory,
  apiWatched,
  apiWatchlist,
  apiCurrentlyWatching,
  apiUpcomingPlan,
  apiSearchHistory,
  apiSaveSettings,
} from '@/lib/api';
import {
  mediaSyncKey,
  searchSyncKey,
  recordPendingAddition,
  recordPendingRemoval,
  recordPendingClear,
  recordPendingWatchlistOrder,
} from '@/lib/sync-guard';

/**
 * Wraps Zustand store mutations with optional backend API calls.
 * When the user is logged in, mutations are persisted to MongoDB immediately.
 * When not logged in, only the local Zustand store (localStorage) is updated.
 */
export function useBackendActions() {
  const { status } = useSession();
  const isAuthenticated = status === 'authenticated';

  const store = useAppStore();

  const addFavorite = (item: Parameters<typeof store.addFavorite>[0]) => {
    recordPendingAddition('favorites', mediaSyncKey(item.id, item.type), item);
    store.addFavorite(item);
    if (isAuthenticated) {
      apiFavorite('add', item).catch((err) =>
        console.error('[freeplix] addFavorite API error:', err)
      );
    }
  };

  const removeFavorite = (id: number, type: 'movie' | 'tv') => {
    recordPendingRemoval('favorites', mediaSyncKey(id, type));
    store.removeFavorite(id, type);
    if (isAuthenticated) {
      apiFavorite('remove', { id, type }).catch((err) =>
        console.error('[freeplix] removeFavorite API error:', err)
      );
    }
  };

  const addToWatchHistory = (item: Parameters<typeof store.addToWatchHistory>[0]) => {
    recordPendingAddition('watchHistory', mediaSyncKey(item.id, item.type), item);
    store.addToWatchHistory(item);
    if (isAuthenticated) {
      apiHistory('add', item).catch((err) =>
        console.error('[freeplix] addToWatchHistory API error:', err)
      );
    }
  };

  const removeFromWatchHistory = (id: number, type: 'movie' | 'tv') => {
    recordPendingRemoval('watchHistory', mediaSyncKey(id, type));
    store.removeFromWatchHistory(id, type);
    if (isAuthenticated) {
      apiHistory('remove', { id, type }).catch((err) =>
        console.error('[freeplix] removeFromWatchHistory API error:', err)
      );
    }
  };

  const clearWatchHistory = () => {
    recordPendingClear('watchHistory');
    store.clearWatchHistory();
    if (isAuthenticated) {
      apiHistory('clear').catch((err) =>
        console.error('[freeplix] clearWatchHistory API error:', err)
      );
    }
  };

  const addToCurrentlyWatching = (item: Parameters<typeof store.addToCurrentlyWatching>[0]) => {
    recordPendingAddition('currentlyWatching', mediaSyncKey(item.id, item.type), item);
    store.addToCurrentlyWatching(item);
    if (isAuthenticated) {
      apiCurrentlyWatching('add', item).catch((err) =>
        console.error('[freeplix] addToCurrentlyWatching API error:', err)
      );
    }
  };

  const removeFromCurrentlyWatching = (id: number, type: 'movie' | 'tv') => {
    recordPendingRemoval('currentlyWatching', mediaSyncKey(id, type));
    store.removeFromCurrentlyWatching(id, type);
    if (isAuthenticated) {
      apiCurrentlyWatching('remove', { id, type }).catch((err) =>
        console.error('[freeplix] removeFromCurrentlyWatching API error:', err)
      );
    }
  };

  const addToAlreadyWatched = (item: Parameters<typeof store.addToAlreadyWatched>[0]) => {
    const key = mediaSyncKey(item.id, item.type);
    recordPendingAddition('alreadyWatched', key, item);
    recordPendingRemoval('watchlist', key);
    recordPendingRemoval('currentlyWatching', key);
    recordPendingRemoval('upcomingPlans', key);
    store.addToAlreadyWatched(item);
    if (isAuthenticated) {
      apiWatched('add', item).catch((err) =>
        console.error('[freeplix] addToAlreadyWatched API error:', err)
      );
    }
  };

  const removeFromAlreadyWatched = (id: number, type: 'movie' | 'tv') => {
    recordPendingRemoval('alreadyWatched', mediaSyncKey(id, type));
    store.removeFromAlreadyWatched(id, type);
    if (isAuthenticated) {
      apiWatched('remove', { id, type }).catch((err) =>
        console.error('[freeplix] removeFromAlreadyWatched API error:', err)
      );
    }
  };

  const addToWatchlist = (item: Parameters<typeof store.addToWatchlist>[0]) => {
    const key = mediaSyncKey(item.id, item.type);
    recordPendingAddition('watchlist', key, item);
    recordPendingRemoval('alreadyWatched', key);
    store.addToWatchlist(item);
    if (isAuthenticated) {
      apiWatchlist('add', item).catch((err) =>
        console.error('[freeplix] addToWatchlist API error:', err)
      );
    }
  };

  const removeFromWatchlist = (id: number, type: 'movie' | 'tv') => {
    recordPendingRemoval('watchlist', mediaSyncKey(id, type));
    store.removeFromWatchlist(id, type);
    if (isAuthenticated) {
      apiWatchlist('remove', { id, type }).catch((err) =>
        console.error('[freeplix] removeFromWatchlist API error:', err)
      );
    }
  };

  const reorderWatchlist = (items: WatchlistItem[]) => {
    const orderedKeys = items.map((item) => mediaSyncKey(item.id, item.type));
    recordPendingWatchlistOrder(orderedKeys);
    store.reorderWatchlist(items);
    if (isAuthenticated) {
      const payload = items.map((item, index) => ({
        id: item.id,
        type: item.type,
        order: index,
      }));
      apiWatchlist('reorder', payload).catch((err) =>
        console.error('[freeplix] reorderWatchlist API error:', err)
      );
    }
  };

  const addUpcomingPlan = (item: Parameters<typeof store.addUpcomingPlan>[0]) => {
    const key = mediaSyncKey(item.id, item.type);
    recordPendingAddition('upcomingPlans', key, item);
    store.addUpcomingPlan(item);
    if (isAuthenticated) {
      apiUpcomingPlan('add', item).catch((err) =>
        console.error('[freeplix] addUpcomingPlan API error:', err)
      );
    }
  };

  const removeUpcomingPlan = (id: number, type: 'movie' | 'tv') => {
    recordPendingRemoval('upcomingPlans', mediaSyncKey(id, type));
    store.removeUpcomingPlan(id, type);
    if (isAuthenticated) {
      apiUpcomingPlan('remove', { id, type }).catch((err) =>
        console.error('[freeplix] removeUpcomingPlan API error:', err)
      );
    }
  };

  const addSearchHistory = (query: string) => {
    const normalized = query.trim();
    if (normalized) {
      recordPendingAddition('searchHistory', searchSyncKey(normalized), {
        query: normalized,
        searchedAt: Date.now(),
      });
    }
    store.addSearchHistory(query);
    if (isAuthenticated) {
      apiSearchHistory('add', query).catch((err) =>
        console.error('[freeplix] addSearchHistory API error:', err)
      );
    }
  };

  const removeSearchHistory = (query: string) => {
    recordPendingRemoval('searchHistory', searchSyncKey(query));
    store.removeSearchHistory(query);
    if (isAuthenticated) {
      apiSearchHistory('remove', query).catch((err) =>
        console.error('[freeplix] removeSearchHistory API error:', err)
      );
    }
  };

  const clearSearchHistory = () => {
    recordPendingClear('searchHistory');
    store.clearSearchHistory();
    if (isAuthenticated) {
      apiSearchHistory('clear').catch((err) =>
        console.error('[freeplix] clearSearchHistory API error:', err)
      );
    }
  };

  const updateFeedSettings = (settings: Parameters<typeof store.updateFeedSettings>[0]) => {
    store.updateFeedSettings(settings);
    if (isAuthenticated) {
      const newSettings = { ...store.feedSettings, ...settings };
      apiSaveSettings(newSettings).catch((err) =>
        console.error('[freeplix] updateFeedSettings API error:', err)
      );
    }
  };

  return {
    // Pass-through read-only state
    mongoSynced: store.mongoSynced,
    favorites: store.favorites,
    watchHistory: store.watchHistory,
    currentlyWatching: store.currentlyWatching,
    dismissedWatchingKeys: store.dismissedWatchingKeys,
    alreadyWatched: store.alreadyWatched,
    watchlist: store.watchlist,
    upcomingPlans: store.upcomingPlans,
    searchHistory: store.searchHistory,
    feedSettings: store.feedSettings,
    isFavorite: store.isFavorite,
    isCurrentlyWatching: store.isCurrentlyWatching,
    isAlreadyWatched: store.isAlreadyWatched,
    isInWatchlist: store.isInWatchlist,
    isUpcomingPlan: store.isUpcomingPlan,
    // Wrapped mutations
    addFavorite,
    removeFavorite,
    addToWatchHistory,
    removeFromWatchHistory,
    clearWatchHistory,
    addToCurrentlyWatching,
    removeFromCurrentlyWatching,
    addToAlreadyWatched,
    removeFromAlreadyWatched,
    addToWatchlist,
    removeFromWatchlist,
    reorderWatchlist,
    addUpcomingPlan,
    removeUpcomingPlan,
    addSearchHistory,
    removeSearchHistory,
    clearSearchHistory,
    updateFeedSettings,
  };
}
