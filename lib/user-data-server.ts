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
}

function stripMongoFields<T>(docs: any[]): T[] {
  return docs.map(({ _id, userId: _uid, updatedAt: _u, ...rest }) => rest as T);
}

export async function getServerUserCollection<T>(
  collectionName: 'favorites' | 'watchHistory' | 'alreadyWatched' | 'watchlist',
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
