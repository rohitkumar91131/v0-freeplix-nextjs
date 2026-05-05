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
    const user = await db.collection('users').findOne({ email: session.user.email });

    if (!user) {
      return Response.json({ favorites: [], watchHistory: [], alreadyWatched: [] });
    }

    return Response.json({
      favorites: user.favorites || [],
      watchHistory: user.watchHistory || [],
      alreadyWatched: user.alreadyWatched || [],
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
    const { favorites, watchHistory, alreadyWatched } = body;

    const db = await getDb();
    await db.collection('users').updateOne(
      { email: session.user.email },
      {
        $set: {
          email: session.user.email,
          name: session.user.name,
          favorites: favorites ?? [],
          watchHistory: watchHistory ?? [],
          alreadyWatched: alreadyWatched ?? [],
          updatedAt: new Date(),
        },
      },
      { upsert: true }
    );

    return Response.json({ success: true });
  } catch (error: any) {
    console.error('[freeplix] POST /api/user/data error:', error.message);
    return Response.json({ error: 'Failed to save user data' }, { status: 500 });
  }
}
