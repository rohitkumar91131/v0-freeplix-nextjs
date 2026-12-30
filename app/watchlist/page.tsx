import WatchlistClient from '@/components/watchlist-client';
import { getServerUserCollection, type ServerWatchlistItem } from '@/lib/user-data-server';
import { sortWatchlistItems } from '@/lib/watchlist-order';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Watchlist — FreePlix',
};

export default async function WatchlistPage() {
  const { authenticated, items } = await getServerUserCollection<ServerWatchlistItem>(
    'watchlist',
    { addedAt: -1 }
  );
  return <WatchlistClient initialItems={sortWatchlistItems(items)} authenticated={authenticated} />;
}
