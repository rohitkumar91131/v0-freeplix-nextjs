import HistoryClient from '@/components/history-client';
import { getServerUserCollection, type ServerWatchHistoryItem } from '@/lib/user-data-server';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Watch History — FreePlix',
};

export default async function HistoryPage() {
  const { authenticated, items } = await getServerUserCollection<ServerWatchHistoryItem>(
    'watchHistory',
    { watchedAt: -1 }
  );
  return <HistoryClient initialItems={items} authenticated={authenticated} />;
}
