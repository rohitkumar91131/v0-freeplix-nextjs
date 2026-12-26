import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Star } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { resolveServerImdbId, safeGetServerMediaDetails } from '@/lib/tmdb-server';
import { resolvePlayerEmbed } from '@/lib/player-provider';
import PlayerPositionTracker from '@/components/player-position-tracker';
import EmbedPlayerFrame from '@/components/embed-player-frame';

export const dynamic = 'force-dynamic';

interface PlayerPageProps {
  params: Promise<{ type: string; id: string }>;
  searchParams: Promise<{ season?: string; episode?: string; provider?: string }>;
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
  const { season, episode, provider } = await searchParams;
  const isValidType = type === 'movie' || type === 'tv';
  const numericId = Number(id);
  const item = isValidType ? await safeGetServerMediaDetails(type, numericId) : null;

  if (!isValidType || !item) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center px-4">
        <div className="text-center space-y-4">
          <p className="text-red-400 text-lg font-medium">Title not found or unavailable</p>
          <Button asChild variant="outline" className="gap-2">
            <Link href={isValidType ? `/detail/${type}/${id}` : '/'}>
              <ArrowLeft className="w-4 h-4" />
              Back to Details
            </Link>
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
  const detailHref = `/detail/${type}/${id}`;

  // Resolve IMDb ID on the server via TMDB external_ids (cached by type + TMDB ID)
  const imdbId = await resolveServerImdbId(type, numericId, item);

  // Resolve and validate the authorized embed provider URL on the server
  const embedResolution = await resolvePlayerEmbed({
    type,
    tmdbId: numericId,
    imdbId,
    season,
    episode,
    requestedProvider: provider,
  });

  return (
    <div className="min-h-screen bg-black flex flex-col">
      <PlayerPositionTracker id={numericId} type={type} season={season} episode={episode} />

      {/* Player Header - Top Bar */}
      <div className="flex items-center justify-between px-4 py-3.5 bg-black/80 backdrop-blur-sm border-b border-white/10">
        <Button asChild variant="ghost" size="sm" className="gap-2 text-white hover:bg-white/15 rounded-xl shrink-0">
          <Link href={detailHref}>
            <ArrowLeft className="w-4 h-4" />
            Back
          </Link>
        </Button>
        <h2 className="text-white text-sm sm:text-lg font-semibold flex-1 ml-3 sm:ml-4 truncate">
          {displayTitle}
        </h2>
      </div>

      {/* Video Player Container */}
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-8">
        <div className="w-full max-w-6xl space-y-6">
          {/* Authorized Provider Iframe or Clear Unavailable Fallback */}
          <EmbedPlayerFrame
            title={displayTitle}
            backHref={detailHref}
            resolution={embedResolution}
          />

          {/* Video Description & Existing TMDB Metadata */}
          <div className="text-white space-y-4">
            {item.overview && (
              <div>
                <h3 className="text-base sm:text-lg font-semibold mb-2">About</h3>
                <p className="text-sm sm:text-base text-gray-300 leading-relaxed">{item.overview}</p>
              </div>
            )}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-white/10">
              <div>
                <p className="text-gray-400 text-xs sm:text-sm">Rating</p>
                <p className="text-white font-semibold flex items-center gap-1.5 mt-0.5">
                  <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
                  {item.vote_average.toFixed(1)}/10
                </p>
              </div>
              {type === 'movie' && 'runtime' in item && item.runtime ? (
                <div>
                  <p className="text-gray-400 text-xs sm:text-sm">Duration</p>
                  <p className="text-white font-semibold mt-0.5">{item.runtime} min</p>
                </div>
              ) : null}
              {type === 'tv' && 'number_of_seasons' in item && item.number_of_seasons ? (
                <div>
                  <p className="text-gray-400 text-xs sm:text-sm">Seasons</p>
                  <p className="text-white font-semibold mt-0.5">{item.number_of_seasons}</p>
                </div>
              ) : null}
              {imdbId && (
                <div>
                  <p className="text-gray-400 text-xs sm:text-sm">IMDb ID</p>
                  <p className="text-white/85 font-mono text-xs sm:text-sm mt-1">{imdbId}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
