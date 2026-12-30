import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/mongodb';

export interface ServerFavoriteItem {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  overview: string;
  vote_average: number;
  date: string;
}

export interface ServerWatchHistoryItem {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  watchedAt: number;
  progress?: number;
  season?: number;
  episode?: number;
}

export interface ServerCurrentlyWatchingItem {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  startedAt: number;
  season?: number;
  episode?: number;
}

export interface ServerAlreadyWatchedItem {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  addedAt: number;
}

export interface ServerWatchlistItem {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  addedAt: number;
  order?: number;
}

function stripMongoFields<T>(docs: any[]): T[] {
  return docs.map(({ _id, userId: _uid, updatedAt: _u, ...rest }) => rest as T);
}

export async function getServerUserCollection<T>(
  collectionName:
    | 'favorites'
    | 'watchHistory'
    | 'currentlyWatching'
    | 'alreadyWatched'
    | 'watchlist'
    | 'upcomingPlans',
  sortField?: Record<string, 1 | -1>
): Promise<{ authenticated: boolean; items: T[] }> {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return { authenticated: false, items: [] };
    }

    const db = await getDb();
    let cursor = db.collection(collectionName).find({ userId: session.user.email });
    if (sortField) {
      cursor = cursor.sort(sortField);
    }
    const docs = await cursor.toArray();
    return { authenticated: true, items: stripMongoFields<T>(docs) };
  } catch (err) {
    console.error(`[SSR] Failed to load ${collectionName}:`, err);
    return { authenticated: false, items: [] };
  }
}

/**
 * Fetches the set of `${type}-${id}` keys for all movies/shows the signed-in
 * user has already watched (marked as watched OR present in watch history).
 */
export async function getServerWatchedKeys(): Promise<Set<string>> {
  const watchedKeys = new Set<string>();
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return watchedKeys;
    }

    const db = await getDb();
    const userId = session.user.email;
    const projection = { _id: 0, id: 1, type: 1 };

    const [alreadyWatchedDocs, watchHistoryDocs] = await Promise.all([
      db.collection('alreadyWatched').find({ userId }, { projection }).toArray(),
      db.collection('watchHistory').find({ userId }, { projection }).toArray(),
    ]);

    for (const doc of alreadyWatchedDocs) {
      if (doc?.id != null && (doc?.type === 'movie' || doc?.type === 'tv')) {
        watchedKeys.add(`${doc.type}-${doc.id}`);
      }
    }
    for (const doc of watchHistoryDocs) {
      if (doc?.id != null && (doc?.type === 'movie' || doc?.type === 'tv')) {
        watchedKeys.add(`${doc.type}-${doc.id}`);
      }
    }
  } catch (err) {
    console.error('[SSR] Failed to load watched keys:', err);
  }
  return watchedKeys;
}
