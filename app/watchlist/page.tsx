import WatchlistClient from '@/components/watchlist-client';
import { getServerUserCollection, type ServerWatchlistItem } from '@/lib/user-data-server';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Watchlist — FreePlix',
};

export default async function WatchlistPage() {
  const { authenticated, items } = await getServerUserCollection<ServerWatchlistItem>(
    'watchlist',
    { addedAt: -1 }
  );
  return <WatchlistClient initialItems={items} authenticated={authenticated} />;
}
