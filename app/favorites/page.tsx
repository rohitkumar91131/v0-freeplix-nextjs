import FavoritesClient from '@/components/favorites-client';
import { getServerUserCollection, type ServerFavoriteItem } from '@/lib/user-data-server';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Favorites — FreePlix',
};

export default async function FavoritesPage() {
  const { authenticated, items } = await getServerUserCollection<ServerFavoriteItem>('favorites');
  return <FavoritesClient initialItems={items} authenticated={authenticated} />;
}
