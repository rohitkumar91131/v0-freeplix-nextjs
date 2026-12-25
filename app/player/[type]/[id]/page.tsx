import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { safeGetServerMediaDetails } from '@/lib/tmdb-server';
import PlayerPositionTracker from '@/components/player-position-tracker';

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
  const item = isValidType ? await safeGetServerMediaDetails(type, numericId) : null;

  if (!isValidType || !item) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-500 text-lg mb-4">Video not found</p>
          <Button asChild variant="outline">
            <Link href={isValidType ? `/detail/${type}/${id}` : '/'}>Back to Details</Link>
          </Button>
        </div>
      </div>
    );
  }

  const title = 'title' in item ? item.title : item.name;
  const displayTitle =
    type === 'tv' && season && episode
      ? `${title} - Season ${season} Episode ${episode}`
      : title;

  const playerUrl =
    type === 'movie'
      ? `https://www.vidking.net/embed/movie/${id}?autoPlay=true&episodeSelector=true`
      : `https://www.vidking.net/embed/tv/${id}/${season || '1'}/${episode || '1'}?autoPlay=true&episodeSelector=true&nextEpisode=true`;

  return (
    <div className="min-h-screen bg-black flex flex-col">
      <PlayerPositionTracker id={numericId} type={type} season={season} episode={episode} />

      {/* Player Header - Top Bar */}
      <div className="flex items-center justify-between p-4 bg-black/50 backdrop-blur-sm border-b border-gray-800">
        <Button asChild variant="ghost" size="sm" className="gap-2 text-white hover:bg-white/20">
          <Link href={`/detail/${type}/${id}`}>
            <ArrowLeft className="w-4 h-4" />
            Back
          </Link>
        </Button>
        <h2 className="text-white text-lg font-semibold flex-1 ml-4 truncate line-clamp-1">
          {displayTitle}
        </h2>
      </div>

      {/* Video Player Container */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-6xl space-y-6">
          {/* Vidking Player Iframe */}
          <div className="w-full rounded-lg overflow-hidden shadow-2xl">
            <iframe
              src={playerUrl}
              width="100%"
              height="600"
              frameBorder="0"
              allowFullScreen
              className="w-full rounded-lg"
              allow="autoplay; fullscreen"
            />
          </div>

          {/* Video Description */}
          <div className="text-white space-y-4">
            <div>
              <h3 className="text-lg font-semibold mb-2">About</h3>
              <p className="text-gray-300">{item.overview}</p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-gray-700">
              <div>
                <p className="text-gray-400 text-sm">Rating</p>
                <p className="text-white font-semibold">★ {item.vote_average.toFixed(1)}/10</p>
              </div>
              {type === 'movie' && 'runtime' in item && item.runtime && (
                <div>
                  <p className="text-gray-400 text-sm">Duration</p>
                  <p className="text-white font-semibold">{item.runtime} min</p>
                </div>
              )}
              {type === 'tv' && 'number_of_seasons' in item && (
                <div>
                  <p className="text-gray-400 text-sm">Seasons</p>
                  <p className="text-white font-semibold">{item.number_of_seasons}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
