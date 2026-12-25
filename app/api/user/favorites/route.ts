import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/mongodb';
import { buildMediaItemFilter, normalizeMediaId } from '@/lib/mongo-helpers';

/**
 * POST /api/user/favorites
 * Body: { action: 'add' | 'remove', item: FavoriteItem }
 * Uses a dedicated `favorites` collection with `userId` as reference.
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
      await db.collection('favorites').updateOne(
        filter,
        { $set: { userId, ...normalizedItem, updatedAt: new Date() } },
        { upsert: true }
      );
    } else if (action === 'remove') {
      await db.collection('favorites').deleteMany(filter);
    } else {
      return Response.json({ error: 'Invalid action' }, { status: 400 });
    }

    return Response.json({ success: true });
  } catch (error: any) {
    console.error('[freeplix] POST /api/user/favorites error:', error.message);
    return Response.json({ error: 'Failed to update favorites' }, { status: 500 });
  }
}
