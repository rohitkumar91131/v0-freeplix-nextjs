'use client';

import { useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { useAppStore } from '@/lib/store';

export function useMongoSync() {
  const { data: session, status } = useSession();
  const { favorites, watchHistory, alreadyWatched, watchlist, searchHistory, addFavorite, addToWatchHistory, addToAlreadyWatched, addToWatchlist, addSearchHistory } =
    useAppStore();
  const loadedRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load data from MongoDB when user logs in
  useEffect(() => {
    if (status !== 'authenticated' || !session?.user?.email || loadedRef.current) return;

    const loadFromMongo = async () => {
      try {
        const response = await fetch('/api/user/data');
        if (!response.ok) return;
        const data = await response.json();

        // Merge MongoDB data into local store (MongoDB takes precedence for logged-in users)
        const store = useAppStore.getState();

        if (data.favorites?.length) {
          // Merge — add any that aren't already in local store
          data.favorites.forEach((item: any) => {
            if (!store.isFavorite(item.id, item.type)) {
              addFavorite(item);
            }
          });
        }

        if (data.watchHistory?.length) {
          data.watchHistory.forEach((item: any) => {
            const alreadyInHistory = store.watchHistory.some(
              (h) => h.id === item.id && h.type === item.type
            );
            if (!alreadyInHistory) {
              addToWatchHistory(item);
            }
          });
        }

        if (data.alreadyWatched?.length) {
          data.alreadyWatched.forEach((item: any) => {
            if (!store.isAlreadyWatched(item.id, item.type)) {
              addToAlreadyWatched(item);
            }
          });
        }

        if (data.watchlist?.length) {
          data.watchlist.forEach((item: any) => {
            if (!store.isInWatchlist(item.id, item.type)) {
              addToWatchlist(item);
            }
          });
        }

        if (data.searchHistory?.length) {
          data.searchHistory
            .slice()
            .reverse()
            .forEach((item: any) => {
              addSearchHistory(item.query);
            });
        }

        loadedRef.current = true;
      } catch (error) {
        console.error('[freeplix] Failed to load user data from MongoDB:', error);
      }
    };

    loadFromMongo();
  }, [status, session?.user?.email, addFavorite, addToWatchHistory, addToAlreadyWatched, addToWatchlist, addSearchHistory]);

  // Save data to MongoDB whenever it changes (debounced, only when logged in)
  useEffect(() => {
    if (status !== 'authenticated' || !loadedRef.current) return;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(async () => {
      try {
        await fetch('/api/user/data', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ favorites, watchHistory, alreadyWatched, watchlist, searchHistory }),
        });
      } catch (error) {
        console.error('[freeplix] Failed to save user data to MongoDB:', error);
      }
    }, 2000);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [favorites, watchHistory, alreadyWatched, watchlist, searchHistory, status]);
}
