import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { sortWatchlistItems, withSequentialOrder } from '@/lib/watchlist-order';

export interface FavoriteItem {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  overview: string;
  vote_average: number;
  date: string;
}

export interface WatchHistoryItem {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  watchedAt: number;
  progress?: number;
  season?: number;
  episode?: number;
}

export interface CurrentlyWatchingItem {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  startedAt: number;
  season?: number;
  episode?: number;
}

export interface AlreadyWatchedItem {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  addedAt: number;
}

export interface WatchlistItem {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  addedAt: number;
  order?: number;
}

export type UpcomingVenue = 'cinema' | 'ott';
export type DockMode = 'watching' | 'watchlist' | 'upcoming';
export type UpcomingVenueFilter = 'all' | 'episodes' | 'cinema' | 'ott';

export interface UpcomingPlanItem {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  venue: UpcomingVenue;
  platform?: string;
  releaseDate?: string | null;
  note?: string;
  addedAt: number;
}

export interface SearchHistoryItem {
  query: string;
  searchedAt: number;
}

interface EpisodeState {
  watched?: boolean;
  liked?: boolean;
  inWatchlist?: boolean;
  watchedAt?: number;
}

interface FeedSettings {
  includePersonalized: boolean;
  includeAi: boolean;
  includeTrending: boolean;
  includeWatchHistory: boolean;
  includeFavorites: boolean;
}

const defaultFeedSettings: FeedSettings = {
  includePersonalized: true,
  includeAi: true,
  includeTrending: true,
  includeWatchHistory: true,
  includeFavorites: true,
};

function isSameMedia(
  entry: { id: number | string; type: 'movie' | 'tv' },
  id: number | string,
  type: 'movie' | 'tv'
): boolean {
  return String(entry.id) === String(id) && entry.type === type;
}

export type PersistedHomeTab = 'new' | 'movies' | 'tv' | 'all-movies';

interface AppStore {
  mongoSynced: boolean;
  setMongoSynced: (synced: boolean) => void;
  activeHomeTab: PersistedHomeTab;
  setActiveHomeTab: (tab: PersistedHomeTab) => void;
  dockMode: DockMode;
  setDockMode: (mode: DockMode) => void;
  upcomingVenueFilter: UpcomingVenueFilter;
  setUpcomingVenueFilter: (filter: UpcomingVenueFilter) => void;
  hasSwipedDockHeader: boolean;
  setHasSwipedDockHeader: (swiped: boolean) => void;
  dismissedUpcomingKeys: string[];
  dismissUpcomingKey: (key: string) => void;
  hydrateFromServer: (data: {
    favorites: FavoriteItem[];
    watchHistory: WatchHistoryItem[];
    currentlyWatching?: CurrentlyWatchingItem[];
    alreadyWatched: AlreadyWatchedItem[];
    watchlist: WatchlistItem[];
    upcomingPlans?: UpcomingPlanItem[];
    searchHistory: SearchHistoryItem[];
  }) => void;
  favorites: FavoriteItem[];
  addFavorite: (item: FavoriteItem) => void;
  removeFavorite: (id: number, type: 'movie' | 'tv') => void;
  isFavorite: (id: number, type: 'movie' | 'tv') => boolean;
  watchHistory: WatchHistoryItem[];
  addToWatchHistory: (item: WatchHistoryItem) => void;
  removeFromWatchHistory: (id: number, type: 'movie' | 'tv') => void;
  updateWatchProgress: (id: number, type: 'movie' | 'tv', progress: number) => void;
  clearWatchHistory: () => void;
  currentlyWatching: CurrentlyWatchingItem[];
  dismissedWatchingKeys: string[];
  addToCurrentlyWatching: (item: CurrentlyWatchingItem) => void;
  removeFromCurrentlyWatching: (id: number, type: 'movie' | 'tv') => void;
  isCurrentlyWatching: (id: number, type: 'movie' | 'tv') => boolean;
  alreadyWatched: AlreadyWatchedItem[];
  addToAlreadyWatched: (item: AlreadyWatchedItem) => void;
  removeFromAlreadyWatched: (id: number, type: 'movie' | 'tv') => void;
  isAlreadyWatched: (id: number, type: 'movie' | 'tv') => boolean;
  watchlist: WatchlistItem[];
  addToWatchlist: (item: WatchlistItem) => void;
  removeFromWatchlist: (id: number, type: 'movie' | 'tv') => void;
  reorderWatchlist: (items: WatchlistItem[]) => void;
  isInWatchlist: (id: number, type: 'movie' | 'tv') => boolean;
  upcomingPlans: UpcomingPlanItem[];
  addUpcomingPlan: (item: UpcomingPlanItem) => void;
  removeUpcomingPlan: (id: number, type: 'movie' | 'tv') => void;
  isUpcomingPlan: (id: number, type: 'movie' | 'tv') => boolean;
  searchHistory: SearchHistoryItem[];
  addSearchHistory: (query: string) => void;
  removeSearchHistory: (query: string) => void;
  clearSearchHistory: () => void;
  episodeStates: Record<string, EpisodeState>;
  setEpisodeState: (tvId: number, season: number, episode: number, state: Partial<EpisodeState>) => void;
  getEpisodeState: (tvId: number, season: number, episode: number) => EpisodeState;
  feedSettings: FeedSettings;
  updateFeedSettings: (settings: Partial<FeedSettings>) => void;
  resetUserData: () => void;
}

export const useAppStore = create<AppStore>()(
  persist(
    (set, get) => ({
      mongoSynced: false,
      setMongoSynced: (synced: boolean) => set({ mongoSynced: synced }),
      activeHomeTab: 'new',
      setActiveHomeTab: (tab: PersistedHomeTab) => set({ activeHomeTab: tab }),
      dockMode: 'watching',
      setDockMode: (mode: DockMode) => set({ dockMode: mode }),
      upcomingVenueFilter: 'all',
      setUpcomingVenueFilter: (filter: UpcomingVenueFilter) => set({ upcomingVenueFilter: filter }),
      hasSwipedDockHeader: false,
      setHasSwipedDockHeader: (swiped: boolean) => set({ hasSwipedDockHeader: swiped }),
      dismissedUpcomingKeys: [],
      dismissUpcomingKey: (key: string) =>
        set((state) => ({
          dismissedUpcomingKeys: state.dismissedUpcomingKeys.includes(key)
            ? state.dismissedUpcomingKeys
            : [key, ...state.dismissedUpcomingKeys].slice(0, 60),
        })),
      hydrateFromServer: (data) =>
        set((state) => ({
          favorites: data.favorites,
          watchHistory: data.watchHistory,
          currentlyWatching: Array.isArray(data.currentlyWatching)
            ? data.currentlyWatching
            : state.currentlyWatching,
          alreadyWatched: data.alreadyWatched,
          watchlist: sortWatchlistItems(data.watchlist),
          upcomingPlans: Array.isArray(data.upcomingPlans)
            ? data.upcomingPlans
            : state.upcomingPlans,
          searchHistory: data.searchHistory,
          mongoSynced: true,
        })),
      favorites: [],
      addFavorite: (item: FavoriteItem) =>
        set((state) => {
          if (state.favorites.some((fav) => isSameMedia(fav, item.id, item.type))) {
            return state;
          }
          return { favorites: [...state.favorites, item] };
        }),
      removeFavorite: (id: number, type: 'movie' | 'tv') =>
        set((state) => ({
          favorites: state.favorites.filter((fav) => !isSameMedia(fav, id, type)),
        })),
      isFavorite: (id: number, type: 'movie' | 'tv') => {
        return get().favorites.some((fav) => isSameMedia(fav, id, type));
      },
      watchHistory: [],
      addToWatchHistory: (item: WatchHistoryItem) =>
        set((state) => {
          const existing = state.watchHistory.find((h) => isSameMedia(h, item.id, item.type));
          const mergedItem: WatchHistoryItem = existing
            ? {
                ...existing,
                ...item,
                season: item.season ?? existing.season,
                episode: item.episode ?? existing.episode,
              }
            : item;
          if (existing) {
            return {
              watchHistory: [
                mergedItem,
                ...state.watchHistory.filter((h) => !isSameMedia(h, item.id, item.type)),
              ],
            };
          }
          return { watchHistory: [mergedItem, ...state.watchHistory] };
        }),
      removeFromWatchHistory: (id: number, type: 'movie' | 'tv') =>
        set((state) => ({
          watchHistory: state.watchHistory.filter((h) => !isSameMedia(h, id, type)),
        })),
      updateWatchProgress: (id: number, type: 'movie' | 'tv', progress: number) =>
        set((state) => ({
          watchHistory: state.watchHistory.map((h) =>
            isSameMedia(h, id, type) ? { ...h, progress } : h
          ),
        })),
      clearWatchHistory: () => set({ watchHistory: [] }),
      currentlyWatching: [],
      dismissedWatchingKeys: [],
      addToCurrentlyWatching: (item: CurrentlyWatchingItem) =>
        set((state) => {
          const key = `${item.type}-${String(item.id)}`;
          const existing = state.currentlyWatching.find((w) => isSameMedia(w, item.id, item.type));
          const merged: CurrentlyWatchingItem = existing
            ? {
                ...existing,
                ...item,
                season: item.season ?? existing.season,
                episode: item.episode ?? existing.episode,
              }
            : item;
          const rest = state.currentlyWatching.filter((w) => !isSameMedia(w, item.id, item.type));
          return {
            currentlyWatching: [merged, ...rest].slice(0, 12),
            dismissedWatchingKeys: state.dismissedWatchingKeys.filter((k) => k !== key),
          };
        }),
      removeFromCurrentlyWatching: (id: number, type: 'movie' | 'tv') =>
        set((state) => {
          const key = `${type}-${String(id)}`;
          const nextDismissed = state.dismissedWatchingKeys.includes(key)
            ? state.dismissedWatchingKeys
            : [key, ...state.dismissedWatchingKeys].slice(0, 50);
          return {
            currentlyWatching: state.currentlyWatching.filter((w) => !isSameMedia(w, id, type)),
            dismissedWatchingKeys: nextDismissed,
          };
        }),
      isCurrentlyWatching: (id: number, type: 'movie' | 'tv') => {
        return get().currentlyWatching.some((w) => isSameMedia(w, id, type));
      },
      alreadyWatched: [],
      addToAlreadyWatched: (item: AlreadyWatchedItem) =>
        set((state) => {
          const exists = state.alreadyWatched.some((w) => isSameMedia(w, item.id, item.type));
          const nextWatchlist = state.watchlist.filter((w) => !isSameMedia(w, item.id, item.type));
          const nextWatching = state.currentlyWatching.filter(
            (w) => !isSameMedia(w, item.id, item.type)
          );
          const nextUpcoming = state.upcomingPlans.filter(
            (w) => !isSameMedia(w, item.id, item.type)
          );
          return {
            alreadyWatched: exists ? state.alreadyWatched : [item, ...state.alreadyWatched],
            watchlist: nextWatchlist,
            currentlyWatching: nextWatching,
            upcomingPlans: nextUpcoming,
          };
        }),
      removeFromAlreadyWatched: (id: number, type: 'movie' | 'tv') =>
        set((state) => ({
          alreadyWatched: state.alreadyWatched.filter((w) => !isSameMedia(w, id, type)),
        })),
      isAlreadyWatched: (id: number, type: 'movie' | 'tv') => {
        return get().alreadyWatched.some((w) => isSameMedia(w, id, type));
      },
      watchlist: [],
      addToWatchlist: (item: WatchlistItem) =>
        set((state) => {
          const exists = state.watchlist.some((w) => isSameMedia(w, item.id, item.type));
          const nextAlreadyWatched = state.alreadyWatched.filter(
            (w) => !isSameMedia(w, item.id, item.type)
          );
          if (exists) {
            return {
              watchlist: state.watchlist,
              alreadyWatched: nextAlreadyWatched,
            };
          }
          const nextWatchlist = withSequentialOrder([item, ...state.watchlist]);
          return {
            watchlist: nextWatchlist,
            alreadyWatched: nextAlreadyWatched,
          };
        }),
      removeFromWatchlist: (id: number, type: 'movie' | 'tv') =>
        set((state) => ({
          watchlist: withSequentialOrder(
            state.watchlist.filter((w) => !isSameMedia(w, id, type))
          ),
        })),
      reorderWatchlist: (items: WatchlistItem[]) =>
        set({
          watchlist: withSequentialOrder(items),
        }),
      isInWatchlist: (id: number, type: 'movie' | 'tv') => {
        return get().watchlist.some((w) => isSameMedia(w, id, type));
      },
      upcomingPlans: [],
      addUpcomingPlan: (item: UpcomingPlanItem) =>
        set((state) => {
          const key = `${item.type}-${String(item.id)}`;
          const existing = state.upcomingPlans.find((u) => isSameMedia(u, item.id, item.type));
          const merged: UpcomingPlanItem = existing
            ? {
                ...existing,
                ...item,
                addedAt: item.addedAt ?? existing.addedAt,
              }
            : item;
          const rest = state.upcomingPlans.filter((u) => !isSameMedia(u, item.id, item.type));
          return {
            upcomingPlans: [merged, ...rest],
            dismissedUpcomingKeys: state.dismissedUpcomingKeys.filter(
              (k) => !k.startsWith(`${key}:`) && k !== key
            ),
          };
        }),
      removeUpcomingPlan: (id: number, type: 'movie' | 'tv') =>
        set((state) => ({
          upcomingPlans: state.upcomingPlans.filter((u) => !isSameMedia(u, id, type)),
        })),
      isUpcomingPlan: (id: number, type: 'movie' | 'tv') => {
        return get().upcomingPlans.some((u) => isSameMedia(u, id, type));
      },
      searchHistory: [],
      addSearchHistory: (query: string) =>
        set((state) => {
          const normalizedQuery = query.trim();
          if (!normalizedQuery) return state;
          const withoutExisting = state.searchHistory.filter(
            (item) => item.query.toLowerCase() !== normalizedQuery.toLowerCase()
          );
          return {
            searchHistory: [
              { query: normalizedQuery, searchedAt: Date.now() },
              ...withoutExisting,
            ].slice(0, 20),
          };
        }),
      removeSearchHistory: (query: string) =>
        set((state) => ({
          searchHistory: state.searchHistory.filter(
            (item) => item.query.toLowerCase() !== query.trim().toLowerCase()
          ),
        })),
      clearSearchHistory: () => set({ searchHistory: [] }),
      episodeStates: {},
      setEpisodeState: (tvId: number, season: number, episode: number, state: Partial<EpisodeState>) =>
        set((prev) => {
          const key = `${tvId}-${season}-${episode}`;
          const nextState: EpisodeState = { ...prev.episodeStates[key], ...state };
          if (state.watched === true) {
            nextState.inWatchlist = false;
          } else if (state.inWatchlist === true) {
            nextState.watched = false;
          }
          return {
            episodeStates: {
              ...prev.episodeStates,
              [key]: nextState,
            },
          };
        }),
      getEpisodeState: (tvId: number, season: number, episode: number): EpisodeState => {
        const key = `${tvId}-${season}-${episode}`;
        return get().episodeStates[key] || {};
      },
      feedSettings: { ...defaultFeedSettings },
      updateFeedSettings: (settings: Partial<FeedSettings>) =>
        set((state) => ({
          feedSettings: { ...state.feedSettings, ...settings },
        })),
      resetUserData: () =>
        set({
          mongoSynced: false,
          favorites: [],
          watchHistory: [],
          currentlyWatching: [],
          dismissedWatchingKeys: [],
          alreadyWatched: [],
          watchlist: [],
          upcomingPlans: [],
          dismissedUpcomingKeys: [],
          searchHistory: [],
          episodeStates: {},
          feedSettings: { ...defaultFeedSettings },
        }),
    }),
    {
      name: 'freeplix-store',
      partialize: (state) => ({
        activeHomeTab: state.activeHomeTab,
        dockMode: state.dockMode,
        upcomingVenueFilter: state.upcomingVenueFilter,
        hasSwipedDockHeader: state.hasSwipedDockHeader,
        dismissedUpcomingKeys: state.dismissedUpcomingKeys,
        favorites: state.favorites,
        watchHistory: state.watchHistory,
        currentlyWatching: state.currentlyWatching,
        dismissedWatchingKeys: state.dismissedWatchingKeys,
        alreadyWatched: state.alreadyWatched,
        watchlist: state.watchlist,
        upcomingPlans: state.upcomingPlans,
        searchHistory: state.searchHistory,
        episodeStates: state.episodeStates,
        feedSettings: state.feedSettings,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        const watchedKeys = new Set(
          state.alreadyWatched.map((item) => `${item.type}-${String(item.id)}`)
        );
        const hasOverlap = state.watchlist.some((item) =>
          watchedKeys.has(`${item.type}-${String(item.id)}`)
        );
        if (!hasOverlap) return;

        const watchedMap = new Map(
          state.alreadyWatched.map((item) => [`${item.type}-${String(item.id)}`, item])
        );
        const cleanWatchlist = state.watchlist.filter((item) => {
          const key = `${item.type}-${String(item.id)}`;
          const watchedItem = watchedMap.get(key);
          if (!watchedItem) return true;
          if ((item.addedAt ?? 0) > (watchedItem.addedAt ?? 0)) {
            watchedMap.delete(key);
            return true;
          }
          return false;
        });

        useAppStore.setState({
          alreadyWatched: Array.from(watchedMap.values()),
          watchlist: sortWatchlistItems(cleanWatchlist),
        });
      },
    }
  )
);
