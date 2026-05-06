'use client';

import { useSession } from 'next-auth/react';
import { useAppStore } from '@/lib/store';
import { apiFavorite, apiHistory, apiWatched, apiSaveSettings } from '@/lib/api';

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
    store.addFavorite(item);
    if (isAuthenticated) {
      apiFavorite('add', item).catch((err) =>
        console.error('[freeplix] addFavorite API error:', err)
      );
    }
  };

  const removeFavorite = (id: number, type: 'movie' | 'tv') => {
    store.removeFavorite(id, type);
    if (isAuthenticated) {
      apiFavorite('remove', { id, type }).catch((err) =>
        console.error('[freeplix] removeFavorite API error:', err)
      );
    }
  };

  const addToWatchHistory = (item: Parameters<typeof store.addToWatchHistory>[0]) => {
    store.addToWatchHistory(item);
    if (isAuthenticated) {
      apiHistory('add', item).catch((err) =>
        console.error('[freeplix] addToWatchHistory API error:', err)
      );
    }
  };

  const removeFromWatchHistory = (id: number, type: 'movie' | 'tv') => {
    store.removeFromWatchHistory(id, type);
    if (isAuthenticated) {
      apiHistory('remove', { id, type }).catch((err) =>
        console.error('[freeplix] removeFromWatchHistory API error:', err)
      );
    }
  };

  const clearWatchHistory = () => {
    store.clearWatchHistory();
    if (isAuthenticated) {
      apiHistory('clear').catch((err) =>
        console.error('[freeplix] clearWatchHistory API error:', err)
      );
    }
  };

  const addToAlreadyWatched = (item: Parameters<typeof store.addToAlreadyWatched>[0]) => {
    store.addToAlreadyWatched(item);
    if (isAuthenticated) {
      apiWatched('add', item).catch((err) =>
        console.error('[freeplix] addToAlreadyWatched API error:', err)
      );
    }
  };

  const removeFromAlreadyWatched = (id: number, type: 'movie' | 'tv') => {
    store.removeFromAlreadyWatched(id, type);
    if (isAuthenticated) {
      apiWatched('remove', { id, type }).catch((err) =>
        console.error('[freeplix] removeFromAlreadyWatched API error:', err)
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
    favorites: store.favorites,
    watchHistory: store.watchHistory,
    alreadyWatched: store.alreadyWatched,
    feedSettings: store.feedSettings,
    isFavorite: store.isFavorite,
    isAlreadyWatched: store.isAlreadyWatched,
    // Wrapped mutations
    addFavorite,
    removeFavorite,
    addToWatchHistory,
    removeFromWatchHistory,
    clearWatchHistory,
    addToAlreadyWatched,
    removeFromAlreadyWatched,
    updateFeedSettings,
  };
}
