import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/mongodb';
import { buildMediaItemFilter, normalizeMediaId } from '@/lib/mongo-helpers';

/**
 * POST /api/user/watchlist
 * Body:
 *   - { action: 'add' | 'remove', item: WatchlistItem }
 *   - { action: 'reorder', items: Array<{ id: number; type: 'movie' | 'tv'; order: number }> }
 * Uses a dedicated `watchlist` collection with `userId` as reference.
 */
export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { action, item, items } = body;
    if (!action) {
      return Response.json({ error: 'Missing action' }, { status: 400 });
    }

    const db = await getDb();
    const userId = session.user.email;

    if (action === 'reorder') {
      if (!Array.isArray(items)) {
        return Response.json({ error: 'Missing items array for reorder' }, { status: 400 });
      }
      const now = new Date();
      const ops = items
        .filter((entry: any) => entry?.id != null && (entry?.type === 'movie' || entry?.type === 'tv'))
        .map((entry: any, index: number) => ({
          updateOne: {
            filter: buildMediaItemFilter(userId, entry.id, entry.type),
            update: {
              $set: {
                order: typeof entry.order === 'number' && Number.isFinite(entry.order) ? entry.order : index,
                updatedAt: now,
              },
            },
          },
        }));

      if (ops.length > 0) {
        await db.collection('watchlist').bulkWrite(ops, { ordered: false });
      }
      return Response.json({ success: true });
    }

    if (!item) {
      return Response.json({ error: 'Missing item' }, { status: 400 });
    }

    const filter = buildMediaItemFilter(userId, item.id, item.type);

    if (action === 'add') {
      const normalizedItem: Record<string, unknown> = { ...item, id: normalizeMediaId(item.id) };
      if (typeof normalizedItem.order !== 'number') {
        const minOrdered = await db
          .collection('watchlist')
          .find({ userId, order: { $type: 'number' } }, { projection: { order: 1 } })
          .sort({ order: 1 })
          .limit(1)
          .toArray();
        if (minOrdered.length > 0 && typeof minOrdered[0].order === 'number') {
          normalizedItem.order = minOrdered[0].order - 1;
        }
      }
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
