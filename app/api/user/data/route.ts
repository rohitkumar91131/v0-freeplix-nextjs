import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/mongodb';
import { sortWatchlistItems } from '@/lib/watchlist-order';

function resolveExclusiveLists(
  alreadyWatched: any[] = [],
  watchlist: any[] = []
): { cleanWatched: any[]; cleanWatchlist: any[] } {
  const watchedMap = new Map<string, any>();
  for (const item of alreadyWatched) {
    if (item?.id != null && item?.type) {
      watchedMap.set(`${item.type}-${item.id}`, item);
    }
  }

  const cleanWatchlist: any[] = [];
  for (const item of watchlist) {
    if (item?.id == null || !item?.type) continue;
    const key = `${item.type}-${item.id}`;
    const watchedEntry = watchedMap.get(key);
    if (!watchedEntry) {
      cleanWatchlist.push(item);
    } else if ((item.addedAt ?? 0) > (watchedEntry.addedAt ?? 0)) {
      // More recently added to watchlist -> keep in watchlist, drop from watched
      watchedMap.delete(key);
      cleanWatchlist.push(item);
    }
  }

  return {
    cleanWatched: Array.from(watchedMap.values()),
    cleanWatchlist: sortWatchlistItems(cleanWatchlist),
  };
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = await getDb();
    const userId = session.user.email;

    const [
      favDocs,
      historyDocs,
      watchingDocs,
      watchedDocs,
      watchlistDocs,
      upcomingDocs,
      searchHistoryDocs,
    ] = await Promise.all([
      db.collection('favorites').find({ userId }).toArray(),
      db.collection('watchHistory').find({ userId }).sort({ watchedAt: -1 }).toArray(),
      db.collection('currentlyWatching').find({ userId }).sort({ startedAt: -1 }).toArray(),
      db.collection('alreadyWatched').find({ userId }).sort({ addedAt: -1 }).toArray(),
      db.collection('watchlist').find({ userId }).sort({ addedAt: -1 }).toArray(),
      db.collection('upcomingPlans').find({ userId }).sort({ addedAt: -1 }).toArray(),
      db.collection('searchHistory').find({ userId }).sort({ searchedAt: -1 }).toArray(),
    ]);

    const strip = (arr: any[]) => arr.map(({ _id, userId: _uid, updatedAt: _u, ...rest }) => rest);
    const { cleanWatched, cleanWatchlist } = resolveExclusiveLists(
      strip(watchedDocs),
      strip(watchlistDocs)
    );

    const watchedKeys = new Set(cleanWatched.map((w: any) => `${w.type}-${w.id}`));
    const cleanWatching = strip(watchingDocs).filter(
      (item: any) => item?.id != null && item?.type && !watchedKeys.has(`${item.type}-${item.id}`)
    );
    const cleanUpcoming = strip(upcomingDocs).filter(
      (item: any) => item?.id != null && item?.type && !watchedKeys.has(`${item.type}-${item.id}`)
    );

    return Response.json({
      favorites: strip(favDocs),
      watchHistory: strip(historyDocs),
      currentlyWatching: cleanWatching,
      alreadyWatched: cleanWatched,
      watchlist: cleanWatchlist,
      upcomingPlans: cleanUpcoming,
      searchHistory: strip(searchHistoryDocs),
    });
  } catch (error: any) {
    console.error('[freeplix] GET /api/user/data error:', error.message);
    return Response.json({ error: 'Failed to load user data' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const {
      favorites,
      watchHistory,
      currentlyWatching,
      alreadyWatched,
      watchlist,
      upcomingPlans,
      searchHistory,
    } = body;
    const { cleanWatched, cleanWatchlist } = resolveExclusiveLists(alreadyWatched, watchlist);

    const db = await getDb();
    const userId = session.user.email;

    await Promise.all([
      (async () => {
        await db.collection('favorites').deleteMany({ userId });
        if (favorites?.length) {
          await db.collection('favorites').insertMany(
            favorites.map((item: any) => ({ ...item, userId, updatedAt: new Date() }))
          );
        }
      })(),
      (async () => {
        await db.collection('watchHistory').deleteMany({ userId });
        if (watchHistory?.length) {
          await db.collection('watchHistory').insertMany(
            watchHistory.map((item: any) => ({ ...item, userId, updatedAt: new Date() }))
          );
        }
      })(),
      (async () => {
        if (!Array.isArray(currentlyWatching)) return;
        await db.collection('currentlyWatching').deleteMany({ userId });
        if (currentlyWatching.length) {
          await db.collection('currentlyWatching').insertMany(
            currentlyWatching.map((item: any) => ({ ...item, userId, updatedAt: new Date() }))
          );
        }
      })(),
      (async () => {
        await db.collection('alreadyWatched').deleteMany({ userId });
        if (cleanWatched.length) {
          await db.collection('alreadyWatched').insertMany(
            cleanWatched.map((item: any) => ({ ...item, userId, updatedAt: new Date() }))
          );
        }
      })(),
      (async () => {
        await db.collection('watchlist').deleteMany({ userId });
        if (cleanWatchlist.length) {
          await db.collection('watchlist').insertMany(
            cleanWatchlist.map((item: any, index: number) => ({
              ...item,
              order: typeof item.order === 'number' ? item.order : index,
              userId,
              updatedAt: new Date(),
            }))
          );
        }
      })(),
      (async () => {
        if (!Array.isArray(upcomingPlans)) return;
        await db.collection('upcomingPlans').deleteMany({ userId });
        if (upcomingPlans.length) {
          await db.collection('upcomingPlans').insertMany(
            upcomingPlans.map((item: any) => ({ ...item, userId, updatedAt: new Date() }))
          );
        }
      })(),
      (async () => {
        await db.collection('searchHistory').deleteMany({ userId });
        if (searchHistory?.length) {
          await db.collection('searchHistory').insertMany(
            searchHistory.map((item: any) => ({ ...item, userId, updatedAt: new Date() }))
          );
        }
      })(),
    ]);

    return Response.json({ success: true });
  } catch (error: any) {
    console.error('[freeplix] POST /api/user/data error:', error.message);
    return Response.json({ error: 'Failed to save user data' }, { status: 500 });
  }
}
