import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AlertTriangle, ArrowLeft } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { resolveServerImdbId, safeGetServerMediaDetails } from '@/lib/tmdb-server';
import { buildVegaPlayWatchUrl } from '@/lib/player-provider';

export const dynamic = 'force-dynamic';

interface PlayerPageProps {
  params: Promise<{ type: string; id: string }>;
  searchParams: Promise<{ season?: string; episode?: string }>;
}

export async function generateMetadata({ params, searchParams }: PlayerPageProps): Promise<Metadata> {
  const { type, id } = await params;
  const { season, episode } = await searchParams;
  if (type !== 'movie' && type !== 'tv') {
    return { title: 'Player — FreePlix' };
  }

  const item = await safeGetServerMediaDetails(type, Number(id));
  if (!item) {
    return { title: 'Player — FreePlix' };
  }

  const title = 'title' in item ? item.title : item.name;
  const suffix = type === 'tv' && season && episode ? ` (S${season}E${episode})` : '';
  return {
    title: `Watch ${title}${suffix} — FreePlix`,
    description: item.overview || `Watch ${title} on FreePlix.`,
  };
}

export default async function PlayerPage({ params, searchParams }: PlayerPageProps) {
  const { type, id } = await params;
  const { season, episode } = await searchParams;
  const isValidType = type === 'movie' || type === 'tv';
  const numericId = Number(id);

  if (!isValidType || !Number.isFinite(numericId) || numericId <= 0) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center px-4">
        <div className="max-w-md text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/25 text-amber-400 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <p className="text-white text-lg font-semibold">Title not found</p>
          <p className="text-white/60 text-sm">
            We could not resolve this title. Please go back and try another movie or show.
          </p>
          <Button asChild variant="outline" className="gap-2 rounded-xl border-white/15 bg-white/5 text-white hover:bg-white/10">
            <Link href="/">
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  // Resolve IMDb ID on the server via TMDB external_ids (cached by type + TMDB ID)
  const imdbId = await resolveServerImdbId(type, numericId);
  const watchUrl = buildVegaPlayWatchUrl(type, imdbId, season, episode);

  if (watchUrl) {
    redirect(watchUrl);
  }

  // Clear fallback when no IMDb ID mapping exists on TMDB
  return (
    <div className="min-h-screen bg-black flex items-center justify-center px-4">
      <div className="max-w-md text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/25 text-amber-400 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="text-white text-lg font-semibold">Playback Unavailable</h2>
        <p className="text-white/65 text-sm leading-relaxed">
          This title does not have an IMDb ID mapping on TMDB yet, so the watch link could not be opened.
        </p>
        <Button asChild variant="outline" className="gap-2 rounded-xl border-white/15 bg-white/5 text-white hover:bg-white/10">
          <Link href={`/detail/${type}/${id}`}>
            <ArrowLeft className="w-4 h-4" />
            Back to Details
          </Link>
        </Button>
      </div>
    </div>
  );
}
