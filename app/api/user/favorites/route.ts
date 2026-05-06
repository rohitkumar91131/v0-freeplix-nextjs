import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/mongodb';

/**
 * POST /api/user/favorites
 * Body: { action: 'add' | 'remove', item: FavoriteItem }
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
    const email = session.user.email;

    if (action === 'add') {
      await db.collection('users').updateOne(
        { email },
        {
          $addToSet: { favorites: item },
          $setOnInsert: { email, watchHistory: [], alreadyWatched: [] },
          $set: { updatedAt: new Date() },
        },
        { upsert: true }
      );
    } else if (action === 'remove') {
      await db.collection('users').updateOne(
        { email },
        {
          $pull: { favorites: { id: item.id, type: item.type } } as any,
          $set: { updatedAt: new Date() },
        }
      );
    } else {
      return Response.json({ error: 'Invalid action' }, { status: 400 });
    }

    return Response.json({ success: true });
  } catch (error: any) {
    console.error('[freeplix] POST /api/user/favorites error:', error.message);
    return Response.json({ error: 'Failed to update favorites' }, { status: 500 });
  }
}
