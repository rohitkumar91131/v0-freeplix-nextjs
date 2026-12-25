import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/mongodb';
import { buildMediaItemFilter, normalizeMediaId } from '@/lib/mongo-helpers';

/**
 * POST /api/user/history
 * Body: { action: 'add' | 'remove' | 'clear', item?: WatchHistoryItem }
 * Uses a dedicated `watchHistory` collection with `userId` as reference.
 */
export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { action, item } = await request.json();
    if (!action) {
      return Response.json({ error: 'Missing action' }, { status: 400 });
    }

    const db = await getDb();
    const userId = session.user.email;

    if (action === 'add') {
      if (!item) return Response.json({ error: 'Missing item' }, { status: 400 });
      const filter = buildMediaItemFilter(userId, item.id, item.type);
      const normalizedItem = { ...item, id: normalizeMediaId(item.id) };
      await db.collection('watchHistory').updateOne(
        filter,
        { $set: { userId, ...normalizedItem, updatedAt: new Date() } },
        { upsert: true }
      );
    } else if (action === 'remove') {
      if (!item) return Response.json({ error: 'Missing item' }, { status: 400 });
      const filter = buildMediaItemFilter(userId, item.id, item.type);
      await db.collection('watchHistory').deleteMany(filter);
    } else if (action === 'clear') {
      await db.collection('watchHistory').deleteMany({ userId });
    } else {
      return Response.json({ error: 'Invalid action' }, { status: 400 });
    }

    return Response.json({ success: true });
  } catch (error: any) {
    console.error('[freeplix] POST /api/user/history error:', error.message);
    return Response.json({ error: 'Failed to update watch history' }, { status: 500 });
  }
}
