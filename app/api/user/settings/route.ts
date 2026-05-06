import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/mongodb';

/**
 * GET  /api/user/settings  — load feed settings
 * PUT  /api/user/settings  — save feed settings
 */
export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = await getDb();
    const user = await db.collection('users').findOne(
      { email: session.user.email },
      { projection: { feedSettings: 1 } }
    );

    return Response.json({ feedSettings: user?.feedSettings ?? null });
  } catch (error: any) {
    console.error('[freeplix] GET /api/user/settings error:', error.message);
    return Response.json({ error: 'Failed to load settings' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { feedSettings } = await request.json();
    if (!feedSettings) {
      return Response.json({ error: 'Missing feedSettings' }, { status: 400 });
    }

    const db = await getDb();
    await db.collection('users').updateOne(
      { email: session.user.email },
      { $set: { feedSettings, updatedAt: new Date() } },
      { upsert: true }
    );

    return Response.json({ success: true });
  } catch (error: any) {
    console.error('[freeplix] PUT /api/user/settings error:', error.message);
    return Response.json({ error: 'Failed to save settings' }, { status: 500 });
  }
}
