import type { Metadata } from 'next';
import Link from 'next/link';
import Header from '@/components/header';
import PersonClient from '@/components/person-client';
import { Button } from '@/components/ui/button';
import { safeGetServerPersonDetails } from '@/lib/tmdb-server';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import { resolveActorPortrait } from '@/lib/actor-portrait/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

interface PersonPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PersonPageProps): Promise<Metadata> {
  const { id } = await params;
  const person = await safeGetServerPersonDetails(Number(id));

  if (!person) {
    return { title: 'Actor Not Found — FreePlix' };
  }

  const profileImage = getTMDBImageUrl(person.profile_path, 'w342');
  const description = person.biography
    ? person.biography.slice(0, 160)
    : `Explore movies and TV shows featuring ${person.name} on FreePlix.`;

  return {
    title: `${person.name} — FreePlix`,
    description,
    openGraph: profileImage ? { images: [profileImage] } : undefined,
  };
}

export default async function PersonPage({ params }: PersonPageProps) {
  const { id } = await params;
  const person = await safeGetServerPersonDetails(Number(id));

  if (!person) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-16 text-center space-y-4">
          <p className="text-red-500 text-lg">Actor details could not be loaded or were not found.</p>
          <Button asChild variant="outline">
            <Link href="/">Back to Home</Link>
          </Button>
        </main>
      </div>
    );
  }

  const portrait = await resolveActorPortrait({
    personId: person.id,
    profilePath: person.profile_path,
  });

  return <PersonClient person={person} portrait={portrait} />;
}
