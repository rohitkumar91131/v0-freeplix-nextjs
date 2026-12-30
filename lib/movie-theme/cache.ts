import 'server-only';
import { getDb } from '@/lib/mongodb';
import {
  MOVIE_THEME_ALGORITHM_VERSION,
  parseMovieTheme,
  type MediaType,
  type MovieTheme,
} from './types';

export const MOVIE_THEMES_COLLECTION = 'movieThemes';
export const MOVIE_THEME_SUCCESS_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface MovieThemeCacheDocument {
  _id: string;
  mediaType: MediaType;
  tmdbId: number;
  algorithmVersion: number;
  sourcePaths: string[];
  theme: MovieTheme;
  generatedAt: Date;
  expiresAt: Date;
}

export interface PersistentThemeStore {
  get(key: string): Promise<MovieTheme | null>;
  set(doc: MovieThemeCacheDocument): Promise<void>;
}

const DB_READ_TIMEOUT_MS = 250;
const DB_WRITE_TIMEOUT_MS = 350;

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
    promise
      .then((value) => {
        if (timer) clearTimeout(timer);
        resolve(value);
      })
      .catch(() => {
        if (timer) clearTimeout(timer);
        resolve(fallback);
      });
  });
}

function isMongoConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);
}

/**
 * Shared MongoDB persistence for public movie/TV palettes (`movieThemes` collection).
 * Completely independent of user session, favorites, watchlist, or history documents.
 * Degrades gracefully when MONGODB_URI is unset or the database is unreachable.
 */
export const mongoThemeStore: PersistentThemeStore = {
  async get(key: string): Promise<MovieTheme | null> {
    if (!isMongoConfigured()) return null;

    return withTimeout(
      (async () => {
        const db = await getDb();
        const collection = db.collection<MovieThemeCacheDocument>(MOVIE_THEMES_COLLECTION);
        const doc = await collection.findOne({ _id: key });
        if (!doc) return null;

        // Validate expiry explicitly because MongoDB TTL deletion runs asynchronously
        const expiresAt =
          doc.expiresAt instanceof Date ? doc.expiresAt.getTime() : new Date(doc.expiresAt).getTime();
        if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
          return null;
        }

        if (doc.algorithmVersion !== MOVIE_THEME_ALGORITHM_VERSION) {
          return null;
        }

        return parseMovieTheme(doc.theme);
      })(),
      DB_READ_TIMEOUT_MS,
      null
    );
  },

  async set(doc: MovieThemeCacheDocument): Promise<void> {
    if (!isMongoConfigured()) return;

    await withTimeout(
      (async () => {
        const db = await getDb();
        const collection = db.collection<MovieThemeCacheDocument>(MOVIE_THEMES_COLLECTION);
        await collection.replaceOne({ _id: doc._id }, doc, { upsert: true });
      })(),
      DB_WRITE_TIMEOUT_MS,
      undefined
    );
  },
};
