import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/mongodb';

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * POST /api/user/search-history
 * Body: { action: 'add' | 'remove' | 'clear', query?: string }
 * Uses a dedicated `searchHistory` collection with `userId` as reference.
 */
export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { action, query } = await request.json();
    if (!action) {
      return Response.json({ error: 'Missing action' }, { status: 400 });
    }

    const db = await getDb();
    const userId = session.user.email;

    if (action === 'add') {
      const normalized = String(query || '').trim();
      if (!normalized) return Response.json({ error: 'Missing query' }, { status: 400 });
      await db.collection('searchHistory').deleteMany({
        userId,
        query: { $regex: `^${escapeRegex(normalized)}$`, $options: 'i' },
      });
      await db.collection('searchHistory').insertOne({
        userId,
        query: normalized,
        searchedAt: Date.now(),
        updatedAt: new Date(),
      });
      const items = await db
        .collection('searchHistory')
        .find({ userId })
        .sort({ searchedAt: -1 })
        .skip(20)
        .toArray();
      if (items.length) {
        await db.collection('searchHistory').deleteMany({
          _id: { $in: items.map((item) => item._id) },
        });
      }
    } else if (action === 'remove') {
      const normalized = String(query || '').trim();
      if (!normalized) return Response.json({ error: 'Missing query' }, { status: 400 });
      await db.collection('searchHistory').deleteMany({
        userId,
        query: { $regex: `^${escapeRegex(normalized)}$`, $options: 'i' },
      });
    } else if (action === 'clear') {
      await db.collection('searchHistory').deleteMany({ userId });
    } else {
      return Response.json({ error: 'Invalid action' }, { status: 400 });
    }

    return Response.json({ success: true });
  } catch (error: any) {
    console.error('[freeplix] POST /api/user/search-history error:', error.message);
    return Response.json({ error: 'Failed to update search history' }, { status: 500 });
  }
}
