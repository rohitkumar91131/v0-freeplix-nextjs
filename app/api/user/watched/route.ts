import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/mongodb';

/**
 * POST /api/user/watched
 * Body: { action: 'add' | 'remove', item: AlreadyWatchedItem }
 * Uses a dedicated `alreadyWatched` collection with `userId` as reference.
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

    if (action === 'add') {
      await db.collection('alreadyWatched').updateOne(
        { userId, id: item.id, type: item.type },
        { $set: { userId, ...item, updatedAt: new Date() } },
        { upsert: true }
      );
    } else if (action === 'remove') {
      await db.collection('alreadyWatched').deleteOne({ userId, id: item.id, type: item.type });
    } else {
      return Response.json({ error: 'Invalid action' }, { status: 400 });
    }

    return Response.json({ success: true });
  } catch (error: any) {
    console.error('[freeplix] POST /api/user/watched error:', error.message);
    return Response.json({ error: 'Failed to update watched list' }, { status: 500 });
  }
}
