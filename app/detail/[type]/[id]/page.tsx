import type { Metadata } from 'next';
import Link from 'next/link';
import Header from '@/components/header';
import DetailClient from '@/components/detail-client';
import { Button } from '@/components/ui/button';
import { safeGetServerMediaDetails } from '@/lib/tmdb-server';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import { getMovieTheme } from '@/lib/movie-theme/server';

export const dynamic = 'force-dynamic';

interface DetailPageProps {
  params: Promise<{ type: string; id: string }>;
}

export async function generateMetadata({ params }: DetailPageProps): Promise<Metadata> {
  const { type, id } = await params;
  if (type !== 'movie' && type !== 'tv') {
    return { title: 'Not Found — FreePlix' };
  }

  const item = await safeGetServerMediaDetails(type, Number(id));
  if (!item) {
    return { title: 'Details — FreePlix' };
  }

  const title = 'title' in item ? item.title : item.name;
  const poster = getTMDBImageUrl(item.backdrop_path || item.poster_path, 'w780');

  return {
    title: `${title} — FreePlix`,
    description: item.overview || `Watch ${title} on FreePlix.`,
    openGraph: poster ? { images: [poster] } : undefined,
  };
}

export default async function DetailPage({ params }: DetailPageProps) {
  const { type, id } = await params;
  const isValidType = type === 'movie' || type === 'tv';
  const item = isValidType ? await safeGetServerMediaDetails(type, Number(id)) : null;

  if (!isValidType || !item) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-16 text-center space-y-4">
          <p className="text-red-500 text-lg">Failed to load details or item not found.</p>
          <Button asChild variant="outline">
            <Link href="/">Back to Home</Link>
          </Button>
        </main>
      </div>
    );
  }

  const initialTheme = await getMovieTheme({
    type,
    id: item.id,
    item,
  }).catch(() => null);

  return <DetailClient item={item} type={type} id={id} initialTheme={initialTheme} />;
}
