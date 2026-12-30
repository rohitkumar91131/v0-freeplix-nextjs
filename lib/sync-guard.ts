export type SyncCollection =
  | 'favorites'
  | 'watchHistory'
  | 'currentlyWatching'
  | 'alreadyWatched'
  | 'watchlist'
  | 'upcomingPlans'
  | 'searchHistory';

const TOMBSTONE_TTL_MS = 30_000;

const removedMap: Record<SyncCollection, Map<string, number>> = {
  favorites: new Map(),
  watchHistory: new Map(),
  currentlyWatching: new Map(),
  alreadyWatched: new Map(),
  watchlist: new Map(),
  upcomingPlans: new Map(),
  searchHistory: new Map(),
};

const clearedAt: Record<SyncCollection, number> = {
  favorites: 0,
  watchHistory: 0,
  currentlyWatching: 0,
  alreadyWatched: 0,
  watchlist: 0,
  upcomingPlans: 0,
  searchHistory: 0,
};

const pendingAddedItems: Record<SyncCollection, Map<string, { item: any; addedAt: number }>> = {
  favorites: new Map(),
  watchHistory: new Map(),
  currentlyWatching: new Map(),
  alreadyWatched: new Map(),
  watchlist: new Map(),
  upcomingPlans: new Map(),
  searchHistory: new Map(),
};

let pendingWatchlistOrder: { keys: string[]; updatedAt: number } | null = null;

export function mediaSyncKey(id: number | string, type: 'movie' | 'tv'): string {
  return `${type}-${String(id)}`;
}

export function searchSyncKey(query: string): string {
  return query.trim().toLowerCase();
}

export function recordPendingRemoval(collection: SyncCollection, key: string): void {
  removedMap[collection].set(key, Date.now());
  pendingAddedItems[collection].delete(key);
}

export function recordPendingClear(collection: SyncCollection): void {
  clearedAt[collection] = Date.now();
  pendingAddedItems[collection].clear();
}

export function recordPendingAddition(collection: SyncCollection, key: string, item: any): void {
  removedMap[collection].delete(key);
  pendingAddedItems[collection].set(key, { item, addedAt: Date.now() });
}

export function recordPendingWatchlistOrder(keys: string[]): void {
  pendingWatchlistOrder = { keys: [...keys], updatedAt: Date.now() };
}

export function getPendingWatchlistOrder(fetchStartedAt?: number): string[] | null {
  if (!pendingWatchlistOrder) return null;
  const now = Date.now();
  if (now - pendingWatchlistOrder.updatedAt > TOMBSTONE_TTL_MS) {
    pendingWatchlistOrder = null;
    return null;
  }
  if (fetchStartedAt && pendingWatchlistOrder.updatedAt < fetchStartedAt) {
    return null;
  }
  return pendingWatchlistOrder.keys;
}

export function isRecentlyRemoved(collection: SyncCollection, key: string, fetchStartedAt?: number): boolean {
  const now = Date.now();
  const clearTs = clearedAt[collection];
  if (clearTs && now - clearTs < TOMBSTONE_TTL_MS && (!fetchStartedAt || clearTs >= fetchStartedAt)) {
    return true;
  }
  const removedAt = removedMap[collection].get(key);
  if (!removedAt) return false;
  if (now - removedAt > TOMBSTONE_TTL_MS) {
    removedMap[collection].delete(key);
    return false;
  }
  return true;
}

export function getPendingAdditions<T>(collection: SyncCollection): T[] {
  const now = Date.now();
  const list: T[] = [];
  for (const [key, entry] of pendingAddedItems[collection].entries()) {
    if (now - entry.addedAt > TOMBSTONE_TTL_MS) {
      pendingAddedItems[collection].delete(key);
    } else {
      list.push(entry.item as T);
    }
  }
  return list;
}

export function resetSyncGuard(): void {
  (Object.keys(removedMap) as SyncCollection[]).forEach((col) => {
    removedMap[col].clear();
    pendingAddedItems[col].clear();
    clearedAt[col] = 0;
  });
  pendingWatchlistOrder = null;
}
