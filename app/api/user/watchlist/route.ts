import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/mongodb';
import { buildMediaItemFilter, normalizeMediaId } from '@/lib/mongo-helpers';

/**
 * POST /api/user/watchlist
 * Body: { action: 'add' | 'remove', item: WatchlistItem }
 * Uses a dedicated `watchlist` collection with `userId` as reference.
 */
export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { action, item } = await request.json();
    if (!action || !item) {
      return Response.json({ error: 'Missing action or item' }, { status: 400 });
    }

    const db = await getDb();
    const userId = session.user.email;
    const filter = buildMediaItemFilter(userId, item.id, item.type);

    if (action === 'add') {
      const normalizedItem = { ...item, id: normalizeMediaId(item.id) };
      await Promise.all([
        db.collection('watchlist').updateOne(
          filter,
          { $set: { ...normalizedItem, userId, updatedAt: new Date() } },
          { upsert: true }
        ),
        db.collection('alreadyWatched').deleteMany(filter),
      ]);
    } else if (action === 'remove') {
      await db.collection('watchlist').deleteMany(filter);
    } else {
      return Response.json({ error: 'Invalid action' }, { status: 400 });
    }

    return Response.json({ success: true });
  } catch (error: any) {
    console.error('[freeplix] POST /api/user/watchlist error:', error.message);
    return Response.json({ error: 'Failed to update watchlist' }, { status: 500 });
  }
}
