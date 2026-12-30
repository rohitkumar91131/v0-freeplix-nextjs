import { getServerTMDBClient, tmdbErrorResponse } from '@/lib/tmdb-server';
import type { TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import {
  extractBestReleaseDate,
  inferReleaseVenueAndPlatform,
} from '@/lib/upcoming-utils';

export type UpcomingSource = 'watching' | 'watchlist' | 'history' | 'favorites';

export interface UpcomingCheckInputItem {
  id: number;
  type: 'movie' | 'tv';
  source?: UpcomingSource;
}

export interface AutoUpcomingResult {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  kind: 'episode' | 'movie' | 'series';
  venue: 'cinema' | 'ott';
  platform?: string;
  releaseDate: string | null;
  season?: number;
  episode?: number;
  episodeName?: string;
  status?: string;
  source?: UpcomingSource;
}

interface CacheEntry {
  fetchedAt: number;
  data: TMDBMovie | TMDBTVShow | null;
}

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_ITEMS_PER_REQUEST = 40;
const CONCURRENCY = 8;

// Global in-memory cache across requests on the same server instance
const globalForCache = globalThis as typeof globalThis & {
  __freeplixUpcomingCheckCache?: Map<string, CacheEntry>;
};
const releaseCache =
  globalForCache.__freeplixUpcomingCheckCache ??
  (globalForCache.__freeplixUpcomingCheckCache = new Map<string, CacheEntry>());

const UNRELEASED_STATUSES = new Set([
  'planned',
  'in production',
  'post production',
  'rumored',
  'pilot',
]);

function normalizeIsoDate(dateStr?: string | null): string | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = dateStr.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

function getTodayIsoFallback(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isDateOnOrAfter(dateStr: string | null, todayIso: string): boolean {
  if (!dateStr) return false;
  return dateStr >= todayIso;
}

function buildAutoUpcomingEntry(
  raw: TMDBMovie | TMDBTVShow,
  type: 'movie' | 'tv',
  todayIso: string,
  source?: UpcomingSource
): AutoUpcomingResult | null {
  const status = (raw.status || '').trim();
  const statusLower = status.toLowerCase();
  const isUnreleasedStatus = UNRELEASED_STATUSES.has(statusLower);

  if (type === 'tv') {
    const tv = raw as TMDBTVShow;
    const inferred = inferReleaseVenueAndPlatform(tv, 'tv');
    const networkName = tv.networks?.[0]?.name || inferred.platform || 'TV Series';

    // 1. Check if a next episode is scheduled on or after today (e.g. Frisco King S1 E4 on Jan 1, 2027)
    const nextEp = tv.next_episode_to_air;
    const nextEpDate = normalizeIsoDate(nextEp?.air_date);
    if (nextEp && nextEpDate && isDateOnOrAfter(nextEpDate, todayIso)) {
      return {
        id: tv.id,
        type: 'tv',
        title: tv.name,
        poster_path: tv.poster_path,
        kind: 'episode',
        venue: 'ott',
        platform: networkName,
        releaseDate: nextEpDate,
        season: nextEp.season_number,
        episode: nextEp.episode_number,
        episodeName: nextEp.name || undefined,
        status: status || undefined,
        source,
      };
    }

    // 2. Otherwise check if the series itself hasn't premiered yet (future first_air_date or unreleased status)
    const firstAirDate = normalizeIsoDate(tv.first_air_date);
    if ((firstAirDate && isDateOnOrAfter(firstAirDate, todayIso)) || isUnreleasedStatus) {
      return {
        id: tv.id,
        type: 'tv',
        title: tv.name,
        poster_path: tv.poster_path,
        kind: 'series',
        venue: 'ott',
        platform: networkName,
        releaseDate: firstAirDate,
        status: status || undefined,
        source,
      };
    }

    return null;
  }

  // Movie
  const movie = raw as TMDBMovie;
  const bestDate = normalizeIsoDate(extractBestReleaseDate(movie, 'movie'));
  const globalDate = normalizeIsoDate(movie.release_date);

  // Pick the best upcoming date (prefer IN/extracted date if >= today, else global if >= today)
  let upcomingDate: string | null = null;
  if (bestDate && isDateOnOrAfter(bestDate, todayIso)) {
    upcomingDate = bestDate;
  } else if (globalDate && isDateOnOrAfter(globalDate, todayIso)) {
    upcomingDate = globalDate;
  }

  if (!upcomingDate && !isUnreleasedStatus) {
    return null;
  }

  const inferred = inferReleaseVenueAndPlatform(movie, 'movie');

  return {
    id: movie.id,
    type: 'movie',
    title: movie.title,
    poster_path: movie.poster_path,
    kind: 'movie',
    venue: inferred.venue,
    platform: inferred.platform || undefined,
    releaseDate: upcomingDate,
    status: status || undefined,
    source,
  };
}

/**
 * POST /api/tmdb/upcoming-check
 * Body: { items: Array<{ id: number; type: 'movie' | 'tv'; source?: UpcomingSource }>, today?: string }
 * Checks user's watching/watchlist/history/favorites titles on TMDB and returns all
 * upcoming movies, upcoming TV premieres, and next airing episodes with future dates.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rawItems: UpcomingCheckInputItem[] = Array.isArray(body?.items) ? body.items : [];
    const todayIso = normalizeIsoDate(body?.today) || getTodayIsoFallback();

    if (rawItems.length === 0) {
      return Response.json({ upcoming: [] });
    }

    // Deduplicate and cap batch size
    const seen = new Set<string>();
    const candidates: UpcomingCheckInputItem[] = [];
    for (const item of rawItems) {
      if (candidates.length >= MAX_ITEMS_PER_REQUEST) break;
      const id = Number(item?.id);
      const type = item?.type === 'tv' ? 'tv' : item?.type === 'movie' ? 'movie' : null;
      if (!id || !Number.isFinite(id) || !type) continue;
      const key = `${type}-${id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push({ id, type, source: item.source });
    }

    const client = getServerTMDBClient();
    const now = Date.now();
    const results: AutoUpcomingResult[] = [];

    // Process in bounded concurrent chunks
    for (let i = 0; i < candidates.length; i += CONCURRENCY) {
      const chunk = candidates.slice(i, i + CONCURRENCY);
      const settled = await Promise.allSettled(
        chunk.map(async (item) => {
          const cacheKey = `${item.type}-${item.id}`;
          const cached = releaseCache.get(cacheKey);
          let data: TMDBMovie | TMDBTVShow | null = null;

          if (cached && now - cached.fetchedAt < CACHE_TTL_MS) {
            data = cached.data;
          } else {
            try {
              data =
                item.type === 'tv'
                  ? await client.getTVReleaseSummary(item.id)
                  : await client.getMovieReleaseSummary(item.id);
              releaseCache.set(cacheKey, { fetchedAt: now, data });
            } catch {
              releaseCache.set(cacheKey, { fetchedAt: now, data: null });
              return null;
            }
          }

          if (!data) return null;
          return buildAutoUpcomingEntry(data, item.type, todayIso, item.source);
        })
      );

      for (const outcome of settled) {
        if (outcome.status === 'fulfilled' && outcome.value) {
          results.push(outcome.value);
        }
      }
    }

    // Prune cache if it grows too large
    if (releaseCache.size > 600) {
      for (const [k, v] of releaseCache.entries()) {
        if (now - v.fetchedAt >= CACHE_TTL_MS) {
          releaseCache.delete(k);
        }
      }
    }

    return Response.json({ upcoming: results });
  } catch (error: any) {
    return tmdbErrorResponse(error);
  }
}
