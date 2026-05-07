import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface FavoriteItem {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  overview: string;
  vote_average: number;
  date: string;
}

interface WatchHistoryItem {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  watchedAt: number;
  progress?: number;
}

interface AlreadyWatchedItem {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  addedAt: number;
}

interface WatchlistItem {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  addedAt: number;
}

interface SearchHistoryItem {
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

interface AppStore {
  apiKey: string;
  setApiKey: (key: string) => void;
  favorites: FavoriteItem[];
  addFavorite: (item: FavoriteItem) => void;
  removeFavorite: (id: number, type: 'movie' | 'tv') => void;
  isFavorite: (id: number, type: 'movie' | 'tv') => boolean;
  watchHistory: WatchHistoryItem[];
  addToWatchHistory: (item: WatchHistoryItem) => void;
  removeFromWatchHistory: (id: number, type: 'movie' | 'tv') => void;
  updateWatchProgress: (id: number, type: 'movie' | 'tv', progress: number) => void;
  clearWatchHistory: () => void;
  alreadyWatched: AlreadyWatchedItem[];
  addToAlreadyWatched: (item: AlreadyWatchedItem) => void;
  removeFromAlreadyWatched: (id: number, type: 'movie' | 'tv') => void;
  isAlreadyWatched: (id: number, type: 'movie' | 'tv') => boolean;
  watchlist: WatchlistItem[];
  addToWatchlist: (item: WatchlistItem) => void;
  removeFromWatchlist: (id: number, type: 'movie' | 'tv') => void;
  isInWatchlist: (id: number, type: 'movie' | 'tv') => boolean;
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
      apiKey: '',
      setApiKey: (key: string) => set({ apiKey: key }),
      favorites: [],
      addFavorite: (item: FavoriteItem) =>
        set((state) => {
          if (state.favorites.some((fav) => fav.id === item.id && fav.type === item.type)) {
            return state;
          }
          return { favorites: [...state.favorites, item] };
        }),
      removeFavorite: (id: number, type: 'movie' | 'tv') =>
        set((state) => ({
          favorites: state.favorites.filter((fav) => !(fav.id === id && fav.type === type)),
        })),
      isFavorite: (id: number, type: 'movie' | 'tv') => {
        return get().favorites.some((fav) => fav.id === id && fav.type === type);
      },
      watchHistory: [],
      addToWatchHistory: (item: WatchHistoryItem) =>
        set((state) => {
          const existing = state.watchHistory.find(
            (h) => h.id === item.id && h.type === item.type
          );
          if (existing) {
            return {
              watchHistory: [
                item,
                ...state.watchHistory.filter(
                  (h) => !(h.id === item.id && h.type === item.type)
                ),
              ],
            };
          }
          return { watchHistory: [item, ...state.watchHistory] };
        }),
      removeFromWatchHistory: (id: number, type: 'movie' | 'tv') =>
        set((state) => ({
          watchHistory: state.watchHistory.filter(
            (h) => !(h.id === id && h.type === type)
          ),
        })),
      updateWatchProgress: (id: number, type: 'movie' | 'tv', progress: number) =>
        set((state) => ({
          watchHistory: state.watchHistory.map((h) =>
            h.id === id && h.type === type ? { ...h, progress } : h
          ),
        })),
      clearWatchHistory: () => set({ watchHistory: [] }),
      alreadyWatched: [],
      addToAlreadyWatched: (item: AlreadyWatchedItem) =>
        set((state) => {
          const exists = state.alreadyWatched.some(
            (w) => w.id === item.id && w.type === item.type
          );
          if (exists) return state;
          return { alreadyWatched: [item, ...state.alreadyWatched] };
        }),
      removeFromAlreadyWatched: (id: number, type: 'movie' | 'tv') =>
        set((state) => ({
          alreadyWatched: state.alreadyWatched.filter(
            (w) => !(w.id === id && w.type === type)
          ),
        })),
      isAlreadyWatched: (id: number, type: 'movie' | 'tv') => {
        return get().alreadyWatched.some((w) => w.id === id && w.type === type);
      },
      watchlist: [],
      addToWatchlist: (item: WatchlistItem) =>
        set((state) => {
          const exists = state.watchlist.some(
            (w) => w.id === item.id && w.type === item.type
          );
          if (exists) return state;
          return { watchlist: [item, ...state.watchlist] };
        }),
      removeFromWatchlist: (id: number, type: 'movie' | 'tv') =>
        set((state) => ({
          watchlist: state.watchlist.filter((w) => !(w.id === id && w.type === type)),
        })),
      isInWatchlist: (id: number, type: 'movie' | 'tv') => {
        return get().watchlist.some((w) => w.id === id && w.type === type);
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
          return {
            episodeStates: {
              ...prev.episodeStates,
              [key]: { ...prev.episodeStates[key], ...state },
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
          favorites: [],
          watchHistory: [],
          alreadyWatched: [],
          watchlist: [],
          searchHistory: [],
          episodeStates: {},
          feedSettings: { ...defaultFeedSettings },
        }),
    }),
    {
      name: 'freeplix-store',
    }
  )
);
