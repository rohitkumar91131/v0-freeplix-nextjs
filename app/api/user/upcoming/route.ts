import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/mongodb';
import { buildMediaItemFilter, normalizeMediaId } from '@/lib/mongo-helpers';

/**
 * POST /api/user/upcoming
 * Body: { action: 'add' | 'remove', item: UpcomingPlanItem }
 * Uses a dedicated `upcomingPlans` collection with `userId` as reference.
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
      const normalizedItem = {
        ...item,
        id: normalizeMediaId(item.id),
        venue: item.venue === 'ott' ? 'ott' : 'cinema',
        addedAt: typeof item.addedAt === 'number' ? item.addedAt : Date.now(),
      };
      await db.collection('upcomingPlans').updateOne(
        filter,
        { $set: { ...normalizedItem, userId, updatedAt: new Date() } },
        { upsert: true }
      );
    } else if (action === 'remove') {
      await db.collection('upcomingPlans').deleteMany(filter);
    } else {
      return Response.json({ error: 'Invalid action' }, { status: 400 });
    }

    return Response.json({ success: true });
  } catch (error: any) {
    console.error('[freeplix] POST /api/user/upcoming error:', error.message);
    return Response.json({ error: 'Failed to update upcoming plans' }, { status: 500 });
  }
}
