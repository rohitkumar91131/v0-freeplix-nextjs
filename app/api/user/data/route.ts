import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/mongodb';

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = await getDb();
    const userId = session.user.email;

    const [favDocs, historyDocs, watchedDocs, watchlistDocs, searchHistoryDocs] = await Promise.all([
      db.collection('favorites').find({ userId }).toArray(),
      db.collection('watchHistory').find({ userId }).sort({ watchedAt: -1 }).toArray(),
      db.collection('alreadyWatched').find({ userId }).sort({ addedAt: -1 }).toArray(),
      db.collection('watchlist').find({ userId }).sort({ addedAt: -1 }).toArray(),
      db.collection('searchHistory').find({ userId }).sort({ searchedAt: -1 }).toArray(),
    ]);

    const strip = (arr: any[]) => arr.map(({ _id, userId: _uid, updatedAt: _u, ...rest }) => rest);

    return Response.json({
      favorites: strip(favDocs),
      watchHistory: strip(historyDocs),
      alreadyWatched: strip(watchedDocs),
      watchlist: strip(watchlistDocs),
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
    const { favorites, watchHistory, alreadyWatched, watchlist, searchHistory } = body;

    const db = await getDb();
    const userId = session.user.email;

    await Promise.all([
      (async () => {
        await db.collection('favorites').deleteMany({ userId });
        if (favorites?.length) {
          await db.collection('favorites').insertMany(
            favorites.map((item: any) => ({ userId, ...item, updatedAt: new Date() }))
          );
        }
      })(),
      (async () => {
        await db.collection('watchHistory').deleteMany({ userId });
        if (watchHistory?.length) {
          await db.collection('watchHistory').insertMany(
            watchHistory.map((item: any) => ({ userId, ...item, updatedAt: new Date() }))
          );
        }
      })(),
      (async () => {
        await db.collection('alreadyWatched').deleteMany({ userId });
        if (alreadyWatched?.length) {
          await db.collection('alreadyWatched').insertMany(
            alreadyWatched.map((item: any) => ({ userId, ...item, updatedAt: new Date() }))
          );
        }
      })(),
      (async () => {
        await db.collection('watchlist').deleteMany({ userId });
        if (watchlist?.length) {
          await db.collection('watchlist').insertMany(
            watchlist.map((item: any) => ({ userId, ...item, updatedAt: new Date() }))
          );
        }
      })(),
      (async () => {
        await db.collection('searchHistory').deleteMany({ userId });
        if (searchHistory?.length) {
          await db.collection('searchHistory').insertMany(
            searchHistory.map((item: any) => ({ userId, ...item, updatedAt: new Date() }))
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
