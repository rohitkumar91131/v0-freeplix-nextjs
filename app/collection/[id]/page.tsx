import type { Metadata } from 'next';
import Link from 'next/link';
import Header from '@/components/header';
import CollectionClient from '@/components/collection-client';
import { Button } from '@/components/ui/button';
import { safeGetServerCollectionDetails } from '@/lib/tmdb-server';
import { getTMDBImageUrl } from '@/lib/tmdb-image';

export const dynamic = 'force-dynamic';

interface CollectionPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: CollectionPageProps): Promise<Metadata> {
  const { id } = await params;
  const collection = await safeGetServerCollectionDetails(Number(id));
  if (!collection) return { title: 'Collection Not Found — FreePlix' };

  const image = getTMDBImageUrl(collection.backdrop_path || collection.poster_path, 'w780');
  return {
    title: `${collection.name} — FreePlix`,
    description: collection.overview || `Browse all movies in ${collection.name}.`,
    openGraph: image ? { images: [image] } : undefined,
  };
}

export default async function CollectionPage({ params }: CollectionPageProps) {
  const { id } = await params;
  const collection = await safeGetServerCollectionDetails(Number(id));

  if (!collection) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-16 text-center space-y-4">
          <p className="text-red-500 text-lg">Collection not found.</p>
          <Button asChild variant="outline">
            <Link href="/">Back to Home</Link>
          </Button>
        </main>
      </div>
    );
  }

  return <CollectionClient collection={collection} />;
}
