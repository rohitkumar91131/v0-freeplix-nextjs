import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/mongodb';

/**
 * POST /api/user/history
 * Body: { action: 'add' | 'remove' | 'clear', item?: WatchHistoryItem }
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
    const email = session.user.email;

    if (action === 'add') {
      if (!item) return Response.json({ error: 'Missing item' }, { status: 400 });
      // Remove existing entry for same id+type, then push to front
      await db.collection('users').updateOne(
        { email },
        {
          $pull: { watchHistory: { id: item.id, type: item.type } } as any,
          $set: { updatedAt: new Date() },
        },
        { upsert: true }
      );
      await db.collection('users').updateOne(
        { email },
        {
          $push: { watchHistory: { $each: [item], $position: 0 } } as any,
        }
      );
    } else if (action === 'remove') {
      if (!item) return Response.json({ error: 'Missing item' }, { status: 400 });
      await db.collection('users').updateOne(
        { email },
        {
          $pull: { watchHistory: { id: item.id, type: item.type } } as any,
          $set: { updatedAt: new Date() },
        }
      );
    } else if (action === 'clear') {
      await db.collection('users').updateOne(
        { email },
        { $set: { watchHistory: [], updatedAt: new Date() } }
      );
    } else {
      return Response.json({ error: 'Invalid action' }, { status: 400 });
    }

    return Response.json({ success: true });
  } catch (error: any) {
    console.error('[freeplix] POST /api/user/history error:', error.message);
    return Response.json({ error: 'Failed to update watch history' }, { status: 500 });
  }
}
