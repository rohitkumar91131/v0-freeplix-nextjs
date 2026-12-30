'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import type {
  TMDBCastMember,
  TMDBCrewMember,
  TMDBMovie,
  TMDBTVShow,
  TMDBWatchProviderRegion,
} from '@/lib/tmdb';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import Header from '@/components/header';
import ScrollToTopButton from '@/components/scroll-to-top';
import SeasonSelector from '@/components/season-selector';
import LazyPosterImage from '@/components/lazy-poster-image';
import ImageGallery, { type GallerySection } from '@/components/image-gallery';
import MediaCard, { type MediaCardData } from '@/components/media-card';
import { MovieThemeScope } from '@/components/movie-theme-scope';
import type { MovieTheme } from '@/lib/movie-theme/types';
import { getWatchPosition } from '@/lib/cookies';
import { applyBrowserMetadata } from '@/lib/browser-metadata';
import { ENABLE_AI_FEATURES } from '@/lib/features';
import type { UpcomingVenue } from '@/lib/store';
import {
  downloadReleaseCalendarReminder,
  extractBestReleaseDate,
  getReleaseCountdown,
  inferReleaseVenueAndPlatform,
  isTitleUpcoming,
} from '@/lib/upcoming-utils';
import {
  Heart,
  Play,
  ArrowLeft,
  CheckCircle,
  Bookmark,
  Clapperboard,
  Sparkles,
  Users,
  Images,
  Video,
  Briefcase,
  MessageSquare,
  ExternalLink,
  Tv,
  CalendarClock,
  Calendar,
  Popcorn,
  Trash2,
  Layers,
  Tag,
  Globe,
  Radio,
} from '@/components/icons';

const DETAIL_AI_DISPLAY_COUNT = 10;
const DETAIL_AI_REQUEST_COUNT = 12;

type AISimilarItem = (TMDBMovie | TMDBTVShow) & {
  media_type?: 'movie' | 'tv';
  isFallback?: boolean;
};

interface DetailClientProps {
  item: TMDBMovie | TMDBTVShow;
  type: 'movie' | 'tv';
  id: string;
  initialTheme?: MovieTheme | null;
}

function formatMoney(amount?: number): string | null {
  if (!amount || amount <= 0) return null;
  if (amount >= 1_000_000_000) return `$${(amount / 1_000_000_000).toFixed(2)}B`;
  if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
  return `$${amount.toLocaleString('en-US')}`;
}

function formatVotes(count?: number): string {
  if (!count || count <= 0) return '';
  if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
  return String(count);
}

function getCertification(item: TMDBMovie | TMDBTVShow, type: 'movie' | 'tv'): string | null {
  if (type === 'movie' && 'release_dates' in item && item.release_dates?.results) {
    const regions = item.release_dates.results;
    const preferred =
      regions.find((r) => r.iso_3166_1 === 'IN') ||
      regions.find((r) => r.iso_3166_1 === 'US') ||
      regions[0];
    const cert = preferred?.release_dates?.find((d) => d.certification?.trim())?.certification;
    return cert?.trim() || null;
  }
  if (type === 'tv' && 'content_ratings' in item && item.content_ratings?.results) {
    const regions = item.content_ratings.results;
    const preferred =
      regions.find((r) => r.iso_3166_1 === 'IN') ||
      regions.find((r) => r.iso_3166_1 === 'US') ||
      regions[0];
    return preferred?.rating?.trim() || null;
  }
  return null;
}

function getWatchProviders(
  item: TMDBMovie | TMDBTVShow
): { region: string; data: TMDBWatchProviderRegion } | null {
  const results = item['watch/providers']?.results;
  if (!results) return null;
  for (const code of ['IN', 'US', 'GB']) {
    const candidate = results[code];
    if (
      candidate &&
      (candidate.flatrate?.length ||
        candidate.free?.length ||
        candidate.ads?.length ||
        candidate.rent?.length ||
        candidate.buy?.length)
    ) {
      return { region: code, data: candidate };
    }
  }
  const firstKey = Object.keys(results).find((code) => {
    const c = results[code];
    return c?.flatrate?.length || c?.rent?.length || c?.buy?.length;
  });
  return firstKey ? { region: firstKey, data: results[firstKey] } : null;
}

export default function DetailClient({ item, type, id, initialTheme = null }: DetailClientProps) {
  const router = useRouter();
  const hasTheme = Boolean(initialTheme);
  const {
    addFavorite,
    removeFavorite,
    addToWatchHistory,
    addToCurrentlyWatching,
    removeFromCurrentlyWatching,
    addToAlreadyWatched,
    removeFromAlreadyWatched,
    addToWatchlist,
    removeFromWatchlist,
    addUpcomingPlan,
    removeUpcomingPlan,
    watchHistory,
    currentlyWatching,
    favorites,
    alreadyWatched,
    watchlist,
    upcomingPlans,
  } = useBackendActions();

  const [activeVideo, setActiveVideo] = useState<{ key: string; name: string } | null>(null);
  const [watchPosition, setWatchPositionState] = useState<{ season: number; episode: number } | null>(null);
  const [mediaHubTab, setMediaHubTab] = useState<'cast' | 'gallery' | 'videos' | 'crew' | 'reviews'>('cast');
  const [expandedReviews, setExpandedReviews] = useState<Set<string>>(new Set());

  const [planDialogOpen, setPlanDialogOpen] = useState(false);
  const [planVenue, setPlanVenue] = useState<UpcomingVenue>(type === 'tv' ? 'ott' : 'cinema');
  const [planPlatform, setPlanPlatform] = useState('');
  const [planReleaseDate, setPlanReleaseDate] = useState('');
  const [planNote, setPlanNote] = useState('');

  const [aiSimilarLoading, setAiSimilarLoading] = useState(false);
  const [aiSimilarError, setAiSimilarError] = useState('');
  const [aiSimilarMovies, setAiSimilarMovies] = useState<AISimilarItem[]>([]);
  const aiRecommendationsRef = useRef<HTMLDivElement | null>(null);

  const isFav = useMemo(
    () => favorites.some((f) => f.id === item.id && f.type === type),
    [favorites, item.id, type]
  );
  const isWatching = useMemo(
    () => currentlyWatching.some((w) => w.id === item.id && w.type === type),
    [currentlyWatching, item.id, type]
  );
  const isWatched = useMemo(
    () => alreadyWatched.some((w) => w.id === item.id && w.type === type),
    [alreadyWatched, item.id, type]
  );
  const isInList = useMemo(
    () => watchlist.some((w) => w.id === item.id && w.type === type),
    [watchlist, item.id, type]
  );
  const existingUpcomingPlan = useMemo(
    () => upcomingPlans.find((u) => u.id === item.id && u.type === type) || null,
    [upcomingPlans, item.id, type]
  );

  const title = 'title' in item ? item.title : item.name;
  const backdropUrl = getTMDBImageUrl(item.backdrop_path, 'w780');
  const posterUrl = getTMDBImageUrl(item.poster_path, 'w342');
  const releaseYear = ('release_date' in item ? item.release_date : item.first_air_date)?.slice(0, 4);
  const certification = useMemo(() => getCertification(item, type), [item, type]);
  const watchProviders = useMemo(() => getWatchProviders(item), [item]);
  const detectedReleaseDate = useMemo(() => extractBestReleaseDate(item, type), [item, type]);
  const inferredPlanDefaults = useMemo(() => inferReleaseVenueAndPlatform(item, type), [item, type]);
  const isUpcomingTitle = useMemo(() => isTitleUpcoming(item, type), [item, type]);
  const existingPlanCountdown = useMemo(
    () =>
      existingUpcomingPlan
        ? getReleaseCountdown(existingUpcomingPlan.releaseDate, existingUpcomingPlan.venue)
        : null,
    [existingUpcomingPlan]
  );

  const openPlanDialog = useCallback(() => {
    if (existingUpcomingPlan) {
      setPlanVenue(existingUpcomingPlan.venue);
      setPlanPlatform(existingUpcomingPlan.platform || '');
      setPlanReleaseDate(existingUpcomingPlan.releaseDate || '');
      setPlanNote(existingUpcomingPlan.note || '');
    } else {
      setPlanVenue(inferredPlanDefaults.venue);
      setPlanPlatform(inferredPlanDefaults.platform);
      setPlanReleaseDate(detectedReleaseDate || '');
      setPlanNote('');
    }
    setPlanDialogOpen(true);
  }, [existingUpcomingPlan, inferredPlanDefaults, detectedReleaseDate]);

  const handleSaveUpcomingPlan = useCallback(() => {
    addUpcomingPlan({
      id: item.id,
      type,
      title,
      poster_path: item.poster_path,
      venue: planVenue,
      platform: planPlatform.trim() || undefined,
      releaseDate: planReleaseDate.trim() || null,
      note: planNote.trim() || undefined,
      addedAt: existingUpcomingPlan?.addedAt ?? Date.now(),
    });
    setPlanDialogOpen(false);
  }, [
    addUpcomingPlan,
    item.id,
    type,
    title,
    item.poster_path,
    planVenue,
    planPlatform,
    planReleaseDate,
    planNote,
    existingUpcomingPlan?.addedAt,
  ]);

  const youtubeVideos = useMemo(
    () => (item.videos?.results ?? []).filter((v) => v.site === 'YouTube'),
    [item.videos?.results]
  );
  const primaryTrailer = useMemo(
    () =>
      youtubeVideos.find(
        (v) => (v.type === 'Trailer' || v.type === 'Teaser') && (v.official || v.type === 'Trailer')
      ) || youtubeVideos[0],
    [youtubeVideos]
  );

  // Full cast (prefer aggregate_credits on TV shows so all seasons + episode counts appear)
  const castList = useMemo<TMDBCastMember[]>(() => {
    if (type === 'tv' && 'aggregate_credits' in item && item.aggregate_credits?.cast?.length) {
      return item.aggregate_credits.cast.slice(0, 24);
    }
    return (item.credits?.cast ?? []).slice(0, 24);
  }, [item, type]);

  // Deduplicated key crew
  const crewList = useMemo<TMDBCrewMember[]>(() => {
    const rawCrew =
      type === 'tv' && 'aggregate_credits' in item && item.aggregate_credits?.crew?.length
        ? item.aggregate_credits.crew
        : item.credits?.crew ?? [];

    const priorityJobs = new Set([
      'Director',
      'Writer',
      'Screenplay',
      'Story',
      'Executive Producer',
      'Producer',
      'Director of Photography',
      'Original Music Composer',
      'Music',
      'Editor',
      'Creator',
    ]);

    const seen = new Map<number, TMDBCrewMember>();
    for (const member of rawCrew) {
      const job = member.job || member.jobs?.[0]?.job || member.department || '';
      if (!seen.has(member.id)) {
        seen.set(member.id, { ...member, job });
      } else if (priorityJobs.has(job)) {
        const prev = seen.get(member.id)!;
        if (prev.job && !prev.job.includes(job)) {
          seen.set(member.id, { ...prev, job: `${prev.job}, ${job}` });
        }
      }
    }

    return Array.from(seen.values())
      .sort((a, b) => {
        const aPrio = priorityJobs.has((a.job || '').split(',')[0].trim()) ? 1 : 0;
        const bPrio = priorityJobs.has((b.job || '').split(',')[0].trim()) ? 1 : 0;
        return bPrio - aPrio;
      })
      .slice(0, 20);
  }, [item, type]);

  const directors = useMemo(
    () =>
      (item.credits?.crew ?? []).filter((m) => m.job === 'Director'),
    [item.credits?.crew]
  );

  // Image Gallery sections (Backdrops, Posters, Logos)
  const gallerySections = useMemo<GallerySection[]>(
    () => [
      {
        id: 'backdrops',
        label: 'Backdrops',
        aspect: 'video',
        images: item.images?.backdrops ?? [],
      },
      {
        id: 'posters',
        label: 'Posters',
        aspect: 'poster',
        images: item.images?.posters ?? [],
      },
      {
        id: 'logos',
        label: 'Logos',
        aspect: 'logo',
        images: item.images?.logos ?? [],
      },
    ],
    [item.images]
  );
  const totalGalleryImages = useMemo(
    () => gallerySections.reduce((sum, s) => sum + s.images.length, 0),
    [gallerySections]
  );

  const keywords = useMemo(() => {
    if (type === 'movie' && 'keywords' in item) {
      return (item.keywords as { keywords?: Array<{ id: number; name: string }> })?.keywords ?? [];
    }
    if (type === 'tv' && 'keywords' in item) {
      return (item.keywords as { results?: Array<{ id: number; name: string }> })?.results ?? [];
    }
    return [];
  }, [item, type]);

  const reviews = item.reviews?.results ?? [];

  // Native TMDB Similar & Recommended titles (deduped)
  const relatedMedia = useMemo(() => {
    const recList = (item.recommendations?.results ?? []) as (TMDBMovie | TMDBTVShow)[];
    const simList = (item.similar?.results ?? []) as (TMDBMovie | TMDBTVShow)[];
    const map = new Map<number, TMDBMovie | TMDBTVShow>();
    for (const entry of [...recList, ...simList]) {
      if (entry.id !== item.id && !map.has(entry.id)) {
        map.set(entry.id, entry);
      }
    }
    return Array.from(map.values()).slice(0, 12);
  }, [item.id, item.recommendations?.results, item.similar?.results]);

  const relatedMap = useMemo(() => {
    const map = new Map<number, TMDBMovie | TMDBTVShow>();
    relatedMedia.forEach((m) => map.set(m.id, m));
    return map;
  }, [relatedMedia]);

  const relatedCards = useMemo<MediaCardData[]>(
    () =>
      relatedMedia.map((entry) => ({
        id: entry.id,
        media_type: type,
        title: 'title' in entry ? entry.title : entry.name,
        poster_path: entry.poster_path,
        vote_average: entry.vote_average ?? 0,
        dateLabel: ('release_date' in entry ? entry.release_date : entry.first_air_date)?.slice(0, 4) || '',
      })),
    [relatedMedia, type]
  );

  const favoriteKeys = useMemo(
    () => new Set(favorites.map((f) => `${f.type}-${f.id}`)),
    [favorites]
  );
  const watchedKeys = useMemo(
    () => new Set(alreadyWatched.map((w) => `${w.type}-${w.id}`)),
    [alreadyWatched]
  );
  const watchlistKeys = useMemo(
    () => new Set(watchlist.map((w) => `${w.type}-${w.id}`)),
    [watchlist]
  );

  const handleToggleRelatedFavorite = useCallback(
    (mediaId: number, mediaType: 'movie' | 'tv') => {
      const entry = relatedMap.get(mediaId);
      if (!entry) return;
      if (favoriteKeys.has(`${mediaType}-${mediaId}`)) {
        removeFavorite(mediaId, mediaType);
      } else {
        addFavorite({
          id: mediaId,
          type: mediaType,
          title: 'title' in entry ? entry.title : entry.name,
          poster_path: entry.poster_path,
          overview: entry.overview,
          vote_average: entry.vote_average,
          date: ('release_date' in entry ? entry.release_date : entry.first_air_date) || '',
        });
      }
    },
    [relatedMap, favoriteKeys, addFavorite, removeFavorite]
  );

  const handleToggleRelatedWatched = useCallback(
    (mediaId: number, mediaType: 'movie' | 'tv') => {
      const entry = relatedMap.get(mediaId);
      if (!entry) return;
      if (watchedKeys.has(`${mediaType}-${mediaId}`)) {
        removeFromAlreadyWatched(mediaId, mediaType);
      } else {
        addToAlreadyWatched({
          id: mediaId,
          type: mediaType,
          title: 'title' in entry ? entry.title : entry.name,
          poster_path: entry.poster_path,
          addedAt: Date.now(),
        });
      }
    },
    [relatedMap, watchedKeys, addToAlreadyWatched, removeFromAlreadyWatched]
  );

  const handleToggleRelatedWatchlist = useCallback(
    (mediaId: number, mediaType: 'movie' | 'tv') => {
      const entry = relatedMap.get(mediaId);
      if (!entry) return;
      if (watchlistKeys.has(`${mediaType}-${mediaId}`)) {
        removeFromWatchlist(mediaId, mediaType);
      } else {
        addToWatchlist({
          id: mediaId,
          type: mediaType,
          title: 'title' in entry ? entry.title : entry.name,
          poster_path: entry.poster_path,
          addedAt: Date.now(),
        });
      }
    },
    [relatedMap, watchlistKeys, addToWatchlist, removeFromWatchlist]
  );

  useEffect(() => {
    const position = getWatchPosition(item.id);
    if (position) setWatchPositionState(position);
  }, [item.id]);

  useEffect(() => {
    applyBrowserMetadata({
      title,
      emoji: type === 'movie' ? '🎬' : '📺',
    });
  }, [title, type]);

  const handleFavoriteClick = () => {
    const date = 'release_date' in item ? item.release_date : item.first_air_date;
    if (isFav) {
      removeFavorite(item.id, type);
    } else {
      addFavorite({
        id: item.id,
        type,
        title,
        poster_path: item.poster_path,
        overview: item.overview,
        vote_average: item.vote_average,
        date,
      });
    }
  };

  const handlePlayClick = () => {
    const now = Date.now();
    addToWatchHistory({
      id: item.id,
      type,
      title,
      poster_path: item.poster_path,
      watchedAt: now,
      season: type === 'tv' ? watchPosition?.season : undefined,
      episode: type === 'tv' ? watchPosition?.episode : undefined,
    });
    addToCurrentlyWatching({
      id: item.id,
      type,
      title,
      poster_path: item.poster_path,
      startedAt: now,
      season: type === 'tv' ? watchPosition?.season : undefined,
      episode: type === 'tv' ? watchPosition?.episode : undefined,
    });
    if (type === 'tv' && watchPosition?.season && watchPosition?.episode) {
      router.push(`/player/tv/${id}?season=${watchPosition.season}&episode=${watchPosition.episode}`);
      return;
    }
    router.push(`/player/${type}/${id}`);
  };

  const handleRecommendSimilarByAI = async () => {
    if (aiSimilarLoading) return;
    const seedTitle = title;
    const seedOverview = item.overview?.trim() || '';
    const mediaLabel = type === 'tv' ? 'TV shows' : 'movies';
    const personalizedTitles = [
      ...watchHistory.map((entry) => entry.title),
      ...favorites.map((entry) => entry.title),
      ...watchlist.map((entry) => entry.title),
    ].filter(Boolean);
    const excludeTitles = Array.from(
      new Set([...alreadyWatched.map((entry) => entry.title), seedTitle].filter(Boolean))
    );

    setAiSimilarLoading(true);
    setAiSimilarError('');

    try {
      const res = await fetch('/api/ai/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            {
              role: 'user',
              content: `Recommend at least ${DETAIL_AI_REQUEST_COUNT} similar ${mediaLabel} for "${seedTitle}". Final picks must be fresh and unseen for me. Context: ${seedOverview}`,
            },
          ],
          selectedMovies: [seedTitle],
          availability: {},
          runtimeMinutes: null,
          watchParty: '',
          watchlist: personalizedTitles.slice(0, 20),
          excludeTitles,
          recommendationCount: DETAIL_AI_REQUEST_COUNT,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Failed to load AI recommendations');

      const watchedSet = new Set(excludeTitles.map((entry) => entry.toLowerCase()));
      const recommendations = Array.isArray(data?.movies)
        ? data.movies
            .filter((entry: TMDBMovie | TMDBTVShow) => {
              const recommendationTitle = ('title' in entry ? entry.title : entry.name).trim().toLowerCase();
              return !watchedSet.has(recommendationTitle);
            })
            .slice(0, DETAIL_AI_DISPLAY_COUNT)
        : [];
      setAiSimilarMovies(recommendations as AISimilarItem[]);
      requestAnimationFrame(() => {
        aiRecommendationsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } catch (err: any) {
      setAiSimilarError(err?.message || 'Failed to load AI recommendations');
      setAiSimilarMovies([]);
    } finally {
      setAiSimilarLoading(false);
    }
  };

  // External links
  const imdbId = item.external_ids?.imdb_id || ('imdb_id' in item ? item.imdb_id : null);
  const externalLinks = [
    imdbId ? { label: 'IMDb', href: `https://www.imdb.com/title/${imdbId}` } : null,
    item.external_ids?.instagram_id
      ? { label: 'Instagram', href: `https://www.instagram.com/${item.external_ids.instagram_id}` }
      : null,
    item.external_ids?.twitter_id
      ? { label: 'X', href: `https://x.com/${item.external_ids.twitter_id}` }
      : null,
    item.homepage ? { label: 'Official Site', href: item.homepage } : null,
  ].filter(Boolean) as Array<{ label: string; href: string }>;

  const movieBudget = type === 'movie' && 'budget' in item ? formatMoney(item.budget) : null;
  const movieRevenue = type === 'movie' && 'revenue' in item ? formatMoney(item.revenue) : null;
  const collection =
    type === 'movie' && 'belongs_to_collection' in item ? item.belongs_to_collection : null;
  const nextEpisode =
    type === 'tv' && 'next_episode_to_air' in item ? item.next_episode_to_air : null;
  const tvCreators = type === 'tv' && 'created_by' in item ? item.created_by ?? [] : [];
  const tvNetworks = type === 'tv' && 'networks' in item ? item.networks ?? [] : [];
  const studios = item.production_companies ?? [];
  const tvSeasons =
    type === 'tv' && 'seasons' in item && item.seasons?.length
      ? item.seasons
      : type === 'tv' && 'number_of_seasons' in item && item.number_of_seasons
        ? Array.from({ length: item.number_of_seasons }, (_, i) => ({
            season_number: i + 1,
            name: `Season ${i + 1}`,
            episode_count: 0,
            poster_path: null,
          }))
        : [];

  return (
    <MovieThemeScope
      theme={initialTheme}
      className={`min-h-screen bg-background text-foreground ${hasTheme ? 'movie-theme-transition' : ''}`}
    >
      <Header />
      <main className="w-full">
        {backdropUrl && (
          <div className="relative h-[340px] sm:h-[420px] w-full overflow-hidden">
            <Image src={backdropUrl} alt={title} fill className="object-cover" priority />
            <div
              className={`absolute inset-0 ${
                hasTheme
                  ? 'movie-hero-gradient'
                  : 'bg-gradient-to-b from-black/30 via-black/35 to-background'
              }`}
            />
          </div>
        )}

        <div
          className={`container mx-auto px-4 ${backdropUrl ? '-mt-28 sm:-mt-36' : 'pt-8'} relative z-10 pb-12 space-y-8`}
        >
          <Button asChild variant="ghost" size="sm" className="gap-2">
            <Link href="/">
              <ArrowLeft className="w-4 h-4" /> Back
            </Link>
          </Button>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 sm:gap-8">
            {/* Poster */}
            <div className="md:col-span-1">
              {posterUrl ? (
                <Image
                  src={posterUrl}
                  alt={title}
                  width={300}
                  height={450}
                  className={`rounded-xl w-44 sm:w-56 md:w-full mx-auto h-auto border ${
                    hasTheme
                      ? 'movie-poster-frame movie-theme-transition'
                      : 'shadow-2xl border-white/10'
                  }`}
                />
              ) : (
                <div className="rounded-xl bg-muted w-full aspect-[2/3] flex items-center justify-center text-muted-foreground">
                  No Image
                </div>
              )}
            </div>

            {/* Main Info */}
            <div className="md:col-span-3 space-y-6">
              <div>
                <h1 className="text-3xl sm:text-4xl font-bold mb-1.5 text-foreground">{title}</h1>
                {item.tagline && (
                  <p
                    className={`text-sm sm:text-base italic mb-3 ${
                      hasTheme ? 'text-muted-foreground' : 'text-white/65'
                    }`}
                  >
                    “{item.tagline}”
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-sm text-muted-foreground">
                  {certification && (
                    <Badge
                      variant="outline"
                      className={
                        hasTheme
                          ? 'border-border text-foreground font-semibold'
                          : 'border-white/30 text-white font-semibold'
                      }
                    >
                      {certification}
                    </Badge>
                  )}
                  {releaseYear && <span>{releaseYear}</span>}
                  <span
                    className={`flex items-center gap-1 font-medium ${
                      hasTheme ? 'text-foreground' : 'text-white'
                    }`}
                  >
                    <span className="text-yellow-400">★</span>
                    {item.vote_average.toFixed(1)}/10
                    {item.vote_count ? (
                      <span className="text-xs text-muted-foreground">
                        ({formatVotes(item.vote_count)})
                      </span>
                    ) : null}
                  </span>
                  {'runtime' in item && item.runtime ? <span>{item.runtime} min</span> : null}
                  {'number_of_seasons' in item && item.number_of_seasons ? (
                    <span>
                      {item.number_of_seasons} Seasons
                      {'number_of_episodes' in item && item.number_of_episodes
                        ? ` • ${item.number_of_episodes} Episodes`
                        : ''}
                    </span>
                  ) : null}
                  {item.status && (
                    <Badge variant="secondary" className="text-xs">
                      {item.status}
                    </Badge>
                  )}
                </div>

                {item.genres && item.genres.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {item.genres.map((genre) => (
                      <Badge key={genre.id} variant="secondary" className="rounded-full">
                        {genre.name}
                      </Badge>
                    ))}
                  </div>
                )}

                {externalLinks.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {externalLinks.map((link) => (
                      <Button
                        key={link.label}
                        asChild
                        size="sm"
                        variant="outline"
                        className={`h-7 rounded-full text-xs gap-1 ${
                          hasTheme
                            ? 'movie-surface-chip hover:border-primary/70 hover:text-[var(--movie-link)] movie-theme-transition'
                            : 'border-white/15 bg-white/5'
                        }`}
                      >
                        <a href={link.href} target="_blank" rel="noopener noreferrer">
                          {link.label}
                          <ExternalLink className="w-3 h-3 opacity-70" />
                        </a>
                      </Button>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2.5 sm:gap-3">
                <Button
                  size="lg"
                  onClick={handlePlayClick}
                  className={
                    hasTheme
                      ? 'gap-2 movie-primary-cta font-bold px-7 rounded-lg movie-theme-transition'
                      : 'gap-2 bg-gradient-to-r from-red-600 to-pink-600 hover:from-red-700 hover:to-pink-700 text-white font-bold px-7 rounded-lg shadow-lg'
                  }
                >
                  <Play className={hasTheme ? 'w-5 h-5 fill-current' : 'w-5 h-5 fill-white'} />
                  {type === 'tv' && watchPosition
                    ? `Resume S${watchPosition.season} E${watchPosition.episode}`
                    : 'Play Now'}
                </Button>
                <Button
                  size="lg"
                  variant={isWatching ? 'default' : 'outline'}
                  onClick={() => {
                    if (isWatching) {
                      removeFromCurrentlyWatching(item.id, type);
                    } else {
                      addToCurrentlyWatching({
                        id: item.id,
                        type,
                        title,
                        poster_path: item.poster_path,
                        startedAt: Date.now(),
                        season: type === 'tv' ? watchPosition?.season : undefined,
                        episode: type === 'tv' ? watchPosition?.episode : undefined,
                      });
                    }
                  }}
                  className={`gap-2 ${
                    isWatching
                      ? 'bg-[#0A84FF] hover:bg-[#0071E3] text-white border-[#0A84FF]'
                      : hasTheme
                        ? 'movie-theme-transition'
                        : ''
                  }`}
                >
                  <Radio className="w-5 h-5" />
                  {isWatching ? 'Watching Now' : 'Watching'}
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={handleFavoriteClick}
                  className={`gap-2 ${hasTheme ? 'movie-theme-transition' : ''}`}
                >
                  <Heart
                    className="w-5 h-5"
                    fill={isFav ? 'currentColor' : 'none'}
                    color={isFav ? '#ef4444' : 'currentColor'}
                  />
                  {isFav ? 'Favorited' : 'Favorite'}
                </Button>
                <Button
                  size="lg"
                  variant={isWatched ? 'default' : 'outline'}
                  onClick={() => {
                    if (isWatched) {
                      removeFromAlreadyWatched(item.id, type);
                    } else {
                      addToAlreadyWatched({
                        id: item.id,
                        type,
                        title,
                        poster_path: item.poster_path,
                        addedAt: Date.now(),
                      });
                    }
                  }}
                  className={`gap-2 ${
                    isWatched
                      ? 'bg-green-600 hover:bg-green-700 text-white border-green-600'
                      : hasTheme
                        ? 'movie-theme-transition'
                        : ''
                  }`}
                >
                  <CheckCircle className="w-5 h-5" />
                  {isWatched ? 'Already Watched' : 'Mark as Watched'}
                </Button>
                <Button
                  size="lg"
                  variant={isInList ? 'default' : 'outline'}
                  onClick={() => {
                    if (isInList) {
                      removeFromWatchlist(item.id, type);
                    } else {
                      addToWatchlist({
                        id: item.id,
                        type,
                        title,
                        poster_path: item.poster_path,
                        addedAt: Date.now(),
                      });
                    }
                  }}
                  className={`gap-2 ${
                    isInList
                      ? 'bg-purple-600 hover:bg-purple-700 text-white border-purple-600'
                      : hasTheme
                        ? 'movie-theme-transition'
                        : ''
                  }`}
                >
                  <Bookmark className="w-5 h-5" />
                  {isInList ? 'In Watchlist' : 'Add to Watchlist'}
                </Button>
                <Button
                  size="lg"
                  variant={existingUpcomingPlan || isUpcomingTitle ? 'default' : 'outline'}
                  onClick={openPlanDialog}
                  className={`gap-2 ${
                    existingUpcomingPlan
                      ? 'bg-amber-500 hover:bg-amber-600 text-black font-semibold border-amber-400'
                      : isUpcomingTitle
                        ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40'
                        : ''
                  }`}
                >
                  {existingUpcomingPlan?.venue === 'ott' || (!existingUpcomingPlan && inferredPlanDefaults.venue === 'ott') ? (
                    <CalendarClock className="w-5 h-5" />
                  ) : (
                    <Popcorn className="w-5 h-5" />
                  )}
                  {existingUpcomingPlan
                    ? existingUpcomingPlan.venue === 'cinema'
                      ? 'Cinema Plan'
                      : `OTT • ${existingUpcomingPlan.platform || 'Tracked'}`
                    : inferredPlanDefaults.venue === 'cinema'
                      ? 'Cinema Plan'
                      : 'Track Release'}
                </Button>
                {primaryTrailer && (
                  <Button
                    size="lg"
                    variant="outline"
                    className={`gap-2 ${hasTheme ? 'movie-theme-transition' : ''}`}
                    onClick={() =>
                      setActiveVideo({ key: primaryTrailer.key, name: `${title} — ${primaryTrailer.name}` })
                    }
                  >
                    <Clapperboard className="w-5 h-5" />
                    Watch Trailer
                  </Button>
                )}
                {ENABLE_AI_FEATURES && (
                  <Button
                    size="lg"
                    variant="outline"
                    className={`gap-2 ${hasTheme ? 'movie-theme-transition' : ''}`}
                    onClick={handleRecommendSimilarByAI}
                    disabled={aiSimilarLoading}
                  >
                    <Sparkles className="w-5 h-5" />
                    {aiSimilarLoading ? 'Getting AI picks...' : 'Recommend Similar by AI'}
                  </Button>
                )}
              </div>

              {/* Active Cinema / Upcoming Release Plan Banner */}
              {existingUpcomingPlan && existingPlanCountdown && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {existingUpcomingPlan.venue === 'cinema' ? (
                      <Popcorn className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <Tv className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                          {existingUpcomingPlan.venue === 'cinema'
                            ? 'Planned for Cinema Hall'
                            : `Planned on ${existingUpcomingPlan.platform || 'OTT'}`}
                        </p>
                        <Badge className="bg-amber-500/20 text-amber-200 border border-amber-400/30 text-[11px]">
                          {existingPlanCountdown.badgeLabel}
                        </Badge>
                      </div>
                      <p className="text-xs sm:text-sm text-white/80 mt-0.5">
                        {existingPlanCountdown.formattedDate
                          ? `Release: ${existingPlanCountdown.formattedDate}`
                          : 'Release date TBA'}
                        {existingUpcomingPlan.venue === 'cinema' && existingUpcomingPlan.platform
                          ? ` • ${existingUpcomingPlan.platform}`
                          : ''}
                        {existingUpcomingPlan.note ? ` — “${existingUpcomingPlan.note}”` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {existingUpcomingPlan.releaseDate && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => downloadReleaseCalendarReminder(existingUpcomingPlan)}
                        className="h-8 gap-1.5 text-xs border-amber-400/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        Calendar
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={openPlanDialog}
                      className="h-8 text-xs border-white/15 bg-white/5 hover:bg-white/10"
                    >
                      Edit
                    </Button>
                  </div>
                </div>
              )}

              {/* Next Episode Banner (Ongoing TV Shows) */}
              {nextEpisode && (
                <div
                  className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    hasTheme
                      ? 'movie-next-ep-banner movie-theme-transition'
                      : 'border-blue-500/30 bg-blue-500/10'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <CalendarClock
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        hasTheme ? 'movie-themed-link' : 'text-blue-400'
                      }`}
                    />
                    <div>
                      <p
                        className={`text-xs font-semibold uppercase tracking-wider ${
                          hasTheme ? 'movie-themed-link' : 'text-blue-300'
                        }`}
                      >
                        Next Episode Airing
                      </p>
                      <p className="text-sm font-semibold text-foreground">
                        S{nextEpisode.season_number} E{nextEpisode.episode_number}: {nextEpisode.name}
                      </p>
                    </div>
                  </div>
                  {nextEpisode.air_date && (
                    <Badge
                      className={
                        hasTheme ? 'movie-accent-btn w-fit' : 'bg-blue-600/80 text-white w-fit'
                      }
                    >
                      {nextEpisode.air_date}
                    </Badge>
                  )}
                </div>
              )}

              {/* Overview + TMDB Facts + Where to Watch */}
              <Card className={hasTheme ? 'movie-theme-transition' : undefined}>
                <CardHeader>
                  <CardTitle className="text-lg">Overview &amp; Details</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <p className="text-muted-foreground leading-relaxed">{item.overview}</p>

                  {/* Directors / Creators + Financial & Language Facts */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 pt-4 border-t border-border/60 text-sm">
                    {directors.length > 0 && (
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Director</p>
                        <div className="flex flex-wrap gap-1.5">
                          {directors.map((d) => (
                            <Link
                              key={d.id}
                              href={`/person/${d.id}`}
                              className={`font-semibold hover:underline ${
                                hasTheme ? 'movie-themed-link' : 'text-blue-400'
                              }`}
                            >
                              {d.name}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                    {tvCreators.length > 0 && (
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Created By</p>
                        <div className="flex flex-wrap gap-1.5">
                          {tvCreators.map((c) => (
                            <Link
                              key={c.id}
                              href={`/person/${c.id}`}
                              className={`font-semibold hover:underline ${
                                hasTheme ? 'movie-themed-link' : 'text-blue-400'
                              }`}
                            >
                              {c.name}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                    {movieBudget && (
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Budget</p>
                        <p className="font-semibold">{movieBudget}</p>
                      </div>
                    )}
                    {movieRevenue && (
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Box Office</p>
                        <p className="font-semibold text-emerald-400">{movieRevenue}</p>
                      </div>
                    )}
                    {item.original_language && (
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Original Language</p>
                        <p className="font-semibold uppercase">{item.original_language}</p>
                      </div>
                    )}
                    {item.spoken_languages && item.spoken_languages.length > 0 && (
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Languages</p>
                        <p className="font-semibold line-clamp-2">
                          {item.spoken_languages.map((l) => l.english_name || l.name).join(', ')}
                        </p>
                      </div>
                    )}
                    {type === 'tv' && 'type' in item && item.type && (
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Show Type</p>
                        <p className="font-semibold">{item.type}</p>
                      </div>
                    )}
                    {type === 'tv' && 'last_air_date' in item && item.last_air_date && (
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Last Aired</p>
                        <p className="font-semibold">{item.last_air_date}</p>
                      </div>
                    )}
                  </div>

                  {/* Where to Watch (OTT Providers) */}
                  {watchProviders && (
                    <div className="pt-4 border-t border-border/60 space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <p className="text-sm font-semibold flex items-center gap-2">
                          <Tv
                            className={`w-4 h-4 ${
                              hasTheme ? 'movie-themed-link' : 'text-blue-400'
                            }`}
                          />
                          Where to Watch ({watchProviders.region})
                        </p>
                        {watchProviders.data.link && (
                          <a
                            href={watchProviders.data.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`text-xs hover:underline flex items-center gap-1 ${
                              hasTheme ? 'movie-themed-link' : 'text-blue-400'
                            }`}
                          >
                            JustWatch / TMDB <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-4">
                        {[
                          { label: 'Stream', list: watchProviders.data.flatrate },
                          { label: 'Free', list: watchProviders.data.free },
                          { label: 'Rent', list: watchProviders.data.rent },
                          { label: 'Buy', list: watchProviders.data.buy },
                        ]
                          .filter((group) => group.list && group.list.length > 0)
                          .map((group) => (
                            <div key={group.label} className="space-y-1.5">
                              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                                {group.label}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {group.list!.slice(0, 6).map((provider) => (
                                  <div
                                    key={`${group.label}-${provider.provider_id}`}
                                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
                                      hasTheme
                                        ? 'movie-surface-chip'
                                        : 'bg-white/5 border-white/10'
                                    }`}
                                    title={provider.provider_name}
                                  >
                                    {provider.logo_path && (
                                      <img
                                        src={`https://image.tmdb.org/t/p/w45${provider.logo_path}`}
                                        alt={provider.provider_name}
                                        className="w-5 h-5 rounded"
                                      />
                                    )}
                                    <span className="text-xs font-medium">
                                      {provider.provider_name}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                  {/* Networks & Production Studios */}
                  {(tvNetworks.length > 0 || studios.length > 0) && (
                    <div className="pt-4 border-t border-border/60 space-y-2.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5" />
                        {tvNetworks.length > 0 ? 'Networks & Studios' : 'Production Studios'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {[...tvNetworks, ...studios].slice(0, 8).map((company) => (
                          <div
                            key={`${company.id}-${company.name}`}
                            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/90 text-zinc-900 text-xs font-semibold"
                          >
                            {company.logo_path ? (
                              <img
                                src={`https://image.tmdb.org/t/p/w92${company.logo_path}`}
                                alt={company.name}
                                className="h-4 w-auto max-w-[70px] object-contain"
                              />
                            ) : (
                              <span>{company.name}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Keywords */}
                  {keywords.length > 0 && (
                    <div className="pt-4 border-t border-border/60 space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5" />
                        Keywords
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {keywords.slice(0, 14).map((kw) => (
                          <span
                            key={kw.id}
                            className={`text-xs px-2.5 py-0.5 rounded-full border ${
                              hasTheme
                                ? 'movie-surface-chip text-muted-foreground'
                                : 'bg-white/5 text-white/75 border-white/10'
                            }`}
                          >
                            #{kw.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Franchise / Collection Card (Movies) */}
              {collection && (
                <Link
                  href={`/collection/${collection.id}`}
                  className={`group relative block rounded-2xl overflow-hidden border transition-all ${
                    hasTheme
                      ? 'border-border hover:border-primary/70 movie-theme-transition'
                      : 'border-white/15 hover:border-blue-500/60'
                  }`}
                >
                  {collection.backdrop_path && (
                    <img
                      src={`https://image.tmdb.org/t/p/w780${collection.backdrop_path}`}
                      alt={collection.name}
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 w-full h-full object-cover opacity-35 group-hover:scale-105 transition-transform duration-500"
                    />
                  )}
                  <div
                    className={`relative p-5 sm:p-6 flex items-center justify-between gap-4 ${
                      hasTheme
                        ? 'movie-collection-gradient'
                        : 'bg-gradient-to-r from-black/85 via-black/65 to-black/40'
                    }`}
                  >
                    <div className="space-y-1">
                      <p
                        className={`text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 ${
                          hasTheme ? 'movie-themed-link' : 'text-blue-400'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5" /> Part of Collection
                      </p>
                      <h3 className="text-lg sm:text-xl font-bold text-foreground">
                        {collection.name}
                      </h3>
                      <p
                        className={`text-xs sm:text-sm ${
                          hasTheme ? 'text-muted-foreground' : 'text-white/75'
                        }`}
                      >
                        Explore all movies &amp; image gallery in this franchise →
                      </p>
                    </div>
                    <Button
                      size="sm"
                      className={`rounded-full shrink-0 ${
                        hasTheme ? 'movie-accent-btn' : 'bg-[#007AFF] hover:bg-[#0062cc]'
                      }`}
                    >
                      View Collection
                    </Button>
                  </div>
                </Link>
              )}

              {/* Seasons & Episodes (TV Shows — includes Season Gallery & Episode Gallery) */}
              {type === 'tv' && tvSeasons.length > 0 && (
                <Card className={hasTheme ? 'movie-theme-transition' : undefined}>
                  <CardHeader>
                    <CardTitle className="text-lg">Seasons, Episodes &amp; Galleries</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <SeasonSelector
                      tvId={item.id}
                      seasons={tvSeasons}
                      showTitle={title}
                      posterPath={item.poster_path}
                    />
                  </CardContent>
                </Card>
              )}

              {/* ── Tabbed Media Hub: Cast | Image Gallery | Videos | Crew | Reviews ── */}
              <Card className={hasTheme ? 'movie-theme-transition' : undefined}>
                <CardContent className="pt-6 space-y-5">
                  <Tabs
                    value={mediaHubTab}
                    onValueChange={(v) =>
                      setMediaHubTab(v as 'cast' | 'gallery' | 'videos' | 'crew' | 'reviews')
                    }
                  >
                    <TabsList
                      className={`rounded-2xl p-1 gap-1 flex-wrap h-auto ${
                        hasTheme ? 'movie-tab-list' : ''
                      }`}
                      style={hasTheme ? undefined : { background: 'rgba(255,255,255,0.07)' }}
                    >
                      <TabsTrigger
                        value="cast"
                        className={`rounded-xl text-xs sm:text-sm gap-1.5 ${
                          hasTheme
                            ? 'movie-tab-trigger'
                            : 'data-[state=active]:bg-[#007AFF] data-[state=active]:text-white'
                        }`}
                      >
                        <Users className="w-4 h-4" />
                        Cast ({castList.length})
                      </TabsTrigger>
                      <TabsTrigger
                        value="gallery"
                        className={`rounded-xl text-xs sm:text-sm gap-1.5 ${
                          hasTheme
                            ? 'movie-tab-trigger'
                            : 'data-[state=active]:bg-[#007AFF] data-[state=active]:text-white'
                        }`}
                      >
                        <Images className="w-4 h-4" />
                        Image Gallery ({totalGalleryImages})
                      </TabsTrigger>
                      <TabsTrigger
                        value="videos"
                        className={`rounded-xl text-xs sm:text-sm gap-1.5 ${
                          hasTheme
                            ? 'movie-tab-trigger'
                            : 'data-[state=active]:bg-[#007AFF] data-[state=active]:text-white'
                        }`}
                      >
                        <Video className="w-4 h-4" />
                        Videos ({youtubeVideos.length})
                      </TabsTrigger>
                      {crewList.length > 0 && (
                        <TabsTrigger
                          value="crew"
                          className={`rounded-xl text-xs sm:text-sm gap-1.5 ${
                            hasTheme
                              ? 'movie-tab-trigger'
                              : 'data-[state=active]:bg-[#007AFF] data-[state=active]:text-white'
                          }`}
                        >
                          <Briefcase className="w-4 h-4" />
                          Crew ({crewList.length})
                        </TabsTrigger>
                      )}
                      {reviews.length > 0 && (
                        <TabsTrigger
                          value="reviews"
                          className={`rounded-xl text-xs sm:text-sm gap-1.5 ${
                            hasTheme
                              ? 'movie-tab-trigger'
                              : 'data-[state=active]:bg-[#007AFF] data-[state=active]:text-white'
                          }`}
                        >
                          <MessageSquare className="w-4 h-4" />
                          Reviews ({reviews.length})
                        </TabsTrigger>
                      )}
                    </TabsList>

                    {/* ── Cast Tab ── */}
                    <TabsContent value="cast" className="mt-5">
                      {castList.length === 0 ? (
                        <p className="text-sm text-muted-foreground py-6 text-center">
                          No cast information available.
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                          {castList.map((actor) => {
                            const roleName =
                              actor.character || actor.roles?.[0]?.character || '';
                            return (
                              <Link
                                key={actor.id}
                                href={`/person/${actor.id}`}
                                className={`group block rounded-xl overflow-hidden border transition-transform duration-200 hover:-translate-y-1 text-center media-card-contain ${
                                  hasTheme
                                    ? 'movie-card-tile movie-theme-transition'
                                    : 'border-white/10 bg-white/[0.03] hover:border-blue-500/50 hover:bg-white/[0.06]'
                                }`}
                              >
                                <div className="relative aspect-[2/3] w-full overflow-hidden bg-zinc-900">
                                  <LazyPosterImage
                                    posterPath={actor.profile_path}
                                    alt={actor.name}
                                    className="md:group-hover:scale-105 transition-transform duration-300"
                                  />
                                  {actor.total_episode_count ? (
                                    <div className="absolute bottom-1.5 right-1.5 bg-black/80 px-1.5 py-0.5 rounded text-[10px] text-white/90">
                                      {actor.total_episode_count} ep
                                    </div>
                                  ) : null}
                                </div>
                                <div className="p-2.5">
                                  <p
                                    className={`font-semibold text-xs sm:text-sm line-clamp-1 transition-colors ${
                                      hasTheme
                                        ? 'text-foreground group-hover:text-[var(--movie-link)]'
                                        : 'group-hover:text-blue-400'
                                    }`}
                                  >
                                    {actor.name}
                                  </p>
                                  {roleName && (
                                    <p className="text-[11px] sm:text-xs text-muted-foreground line-clamp-1 mt-0.5">
                                      {roleName}
                                    </p>
                                  )}
                                </div>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </TabsContent>

                    {/* ── Image Gallery Tab (Right next to Cast!) ── */}
                    <TabsContent value="gallery" className="mt-5">
                      <ImageGallery
                        sections={gallerySections}
                        emptyMessage={`No gallery images found for this ${type === 'movie' ? 'movie' : 'series'}.`}
                      />
                    </TabsContent>

                    {/* ── Videos Tab ── */}
                    <TabsContent value="videos" className="mt-5">
                      {youtubeVideos.length === 0 ? (
                        <p className="text-sm text-muted-foreground py-6 text-center">
                          No videos or trailers available.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {youtubeVideos.slice(0, 12).map((video) => (
                            <button
                              key={video.id}
                              type="button"
                              onClick={() => setActiveVideo({ key: video.key, name: video.name })}
                              className={`group rounded-xl overflow-hidden border text-left transition-transform duration-200 hover:-translate-y-0.5 ${
                                hasTheme
                                  ? 'movie-card-tile movie-theme-transition'
                                  : 'border-white/10 bg-zinc-900/70 hover:border-blue-500/50'
                              }`}
                            >
                              <div className="relative aspect-video bg-black overflow-hidden">
                                <img
                                  src={`https://img.youtube.com/vi/${video.key}/hqdefault.jpg`}
                                  alt={video.name}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover md:group-hover:scale-105 transition-transform duration-300"
                                />
                                <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                                  <div
                                    className={`p-3 rounded-full shadow-lg ${
                                      hasTheme ? 'movie-accent-btn' : 'bg-red-600/90'
                                    }`}
                                  >
                                    <Play
                                      className={
                                        hasTheme
                                          ? 'w-5 h-5 fill-current'
                                          : 'w-5 h-5 text-white fill-white'
                                      }
                                    />
                                  </div>
                                </div>
                                <Badge className="absolute top-2 left-2 bg-black/80 text-white text-[11px]">
                                  {video.type}
                                </Badge>
                              </div>
                              <div className="p-3">
                                <p className="text-xs sm:text-sm font-medium line-clamp-2 text-foreground">
                                  {video.name}
                                </p>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </TabsContent>

                    {/* ── Crew Tab ── */}
                    <TabsContent value="crew" className="mt-5">
                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                        {crewList.map((member) => (
                          <Link
                            key={member.id}
                            href={`/person/${member.id}`}
                            className={`group block rounded-xl overflow-hidden border text-center media-card-contain ${
                              hasTheme
                                ? 'movie-card-tile movie-theme-transition'
                                : 'border-white/10 bg-white/[0.03] hover:border-blue-500/50'
                            }`}
                          >
                            <div className="relative aspect-[2/3] w-full overflow-hidden bg-zinc-900">
                              <LazyPosterImage posterPath={member.profile_path} alt={member.name} />
                            </div>
                            <div className="p-2.5">
                              <p
                                className={`font-semibold text-xs sm:text-sm line-clamp-1 ${
                                  hasTheme
                                    ? 'text-foreground group-hover:text-[var(--movie-link)] transition-colors'
                                    : 'group-hover:text-blue-400'
                                }`}
                              >
                                {member.name}
                              </p>
                              {member.job && (
                                <p className="text-[11px] sm:text-xs text-muted-foreground line-clamp-1 mt-0.5">
                                  {member.job}
                                </p>
                              )}
                            </div>
                          </Link>
                        ))}
                      </div>
                    </TabsContent>

                    {/* ── Reviews Tab ── */}
                    <TabsContent value="reviews" className="mt-5 space-y-4">
                      {reviews.slice(0, 8).map((review) => {
                        const isExpanded = expandedReviews.has(review.id);
                        const rating = review.author_details?.rating;
                        const isLong = review.content.length > 360;
                        return (
                          <div
                            key={review.id}
                            className={`p-4 rounded-xl border space-y-2 ${
                              hasTheme
                                ? 'movie-card-tile movie-theme-transition'
                                : 'border-white/10 bg-white/[0.03]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-sm text-foreground">
                                  {review.author}
                                </span>
                                {typeof rating === 'number' && (
                                  <Badge variant="secondary" className="text-xs gap-1">
                                    <span className="text-yellow-400">★</span> {rating}/10
                                  </Badge>
                                )}
                              </div>
                              <span className="text-xs text-muted-foreground">
                                {review.created_at?.slice(0, 10)}
                              </span>
                            </div>
                            <p
                              className={`text-xs sm:text-sm text-muted-foreground leading-relaxed whitespace-pre-line ${
                                !isExpanded && isLong ? 'line-clamp-4' : ''
                              }`}
                            >
                              {review.content}
                            </p>
                            {isLong && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className={`px-0 h-auto text-xs hover:bg-transparent ${
                                  hasTheme ? 'movie-themed-link' : 'text-blue-400'
                                }`}
                                onClick={() =>
                                  setExpandedReviews((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(review.id)) next.delete(review.id);
                                    else next.add(review.id);
                                    return next;
                                  })
                                }
                              >
                                {isExpanded ? 'Show less' : 'Read full review'}
                              </Button>
                            )}
                          </div>
                        );
                      })}
                    </TabsContent>
                  </Tabs>
                </CardContent>
              </Card>

              {/* Native TMDB More Like This (Recommended + Similar) */}
              {relatedCards.length > 0 && (
                <section className="space-y-4">
                  <h2 className="text-xl font-bold text-foreground">More Like This</h2>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                    {relatedCards.map((card) => {
                      const key = `${card.media_type}-${card.id}`;
                      return (
                        <MediaCard
                          key={key}
                          item={card}
                          isFav={favoriteKeys.has(key)}
                          isWatched={watchedKeys.has(key)}
                          inWatchlist={watchlistKeys.has(key)}
                          onToggleFavorite={handleToggleRelatedFavorite}
                          onToggleWatched={handleToggleRelatedWatched}
                          onToggleWatchlist={handleToggleRelatedWatchlist}
                        />
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Legacy AI Similar section (hidden when ENABLE_AI_FEATURES is false) */}
              {ENABLE_AI_FEATURES && (
                <div ref={aiRecommendationsRef}>
                  <Card className={hasTheme ? 'movie-theme-transition' : undefined}>
                    <CardHeader>
                      <CardTitle className="text-lg flex items-center gap-2">
                        <Sparkles className="w-5 h-5" />
                        Similar Recommendations by AI
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      {aiSimilarError && <p className="text-sm text-red-500 mb-4">{aiSimilarError}</p>}
                      {!aiSimilarLoading && aiSimilarMovies.length > 0 && (
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                          {aiSimilarMovies.map((movie) => {
                            const movieTitle = 'title' in movie ? movie.title : movie.name;
                            const recType = movie.media_type === 'tv' ? 'tv' : 'movie';
                            return (
                              <Link
                                key={`ai-similar-${movie.id}`}
                                href={`/detail/${recType}/${movie.id}`}
                                className={`group rounded-lg overflow-hidden border ${
                                  hasTheme ? 'movie-card-tile movie-theme-transition' : 'bg-muted/20'
                                }`}
                              >
                                <div className="aspect-[2/3]">
                                  <LazyPosterImage posterPath={movie.poster_path} alt={movieTitle} />
                                </div>
                                <p className="p-2 text-xs font-medium line-clamp-2 text-foreground">
                                  {movieTitle}
                                </p>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* YouTube Trailer / Video Modal */}
      <Dialog
        open={Boolean(activeVideo)}
        onOpenChange={(open) => {
          if (!open) setActiveVideo(null);
        }}
      >
        <DialogContent className="max-w-4xl p-2 sm:p-4">
          <DialogHeader className="px-2">
            <DialogTitle>{activeVideo?.name}</DialogTitle>
          </DialogHeader>
          {activeVideo && (
            <div className="w-full aspect-video overflow-hidden rounded-lg">
              <iframe
                src={`https://www.youtube.com/embed/${activeVideo.key}?autoplay=1&rel=0`}
                title={activeVideo.name}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Cinema / Upcoming Release Plan Modal */}
      <Dialog open={planDialogOpen} onOpenChange={setPlanDialogOpen}>
        <DialogContent className="max-w-md border-white/15 bg-[#141418] text-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Popcorn className="w-5 h-5 text-amber-400" />
              {existingUpcomingPlan ? 'Edit Release Plan' : 'Track Upcoming Release'}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 pt-1">
            {/* Where to watch */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-white/60">
                Where will you watch?
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPlanVenue('cinema');
                    if (['Netflix', 'Prime Video', 'JioHotstar', 'Apple TV+', 'SonyLIV', 'ZEE5'].includes(planPlatform)) {
                      setPlanPlatform('');
                    }
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold border transition-all ${
                    planVenue === 'cinema'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-sm'
                      : 'bg-white/[0.04] border-white/10 text-white/65 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <Popcorn className="w-4 h-4" />
                  Cinema Hall
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlanVenue('ott');
                    if (!planPlatform) {
                      setPlanPlatform(inferredPlanDefaults.platform || 'Netflix');
                    }
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold border transition-all ${
                    planVenue === 'ott'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-sm'
                      : 'bg-white/[0.04] border-white/10 text-white/65 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <Tv className="w-4 h-4" />
                  OTT Platform
                </button>
              </div>
            </div>

            {/* Quick platform / format selector */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-white/60">
                {planVenue === 'cinema' ? 'Format / Theatre (Optional)' : 'Streaming Platform'}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(planVenue === 'cinema'
                  ? ['IMAX', 'PVR / INOX', 'Dolby', '3D']
                  : ['Netflix', 'Prime Video', 'JioHotstar', 'Apple TV+', 'SonyLIV', 'ZEE5']
                ).map((chip) => {
                  const active = planPlatform.toLowerCase() === chip.toLowerCase();
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setPlanPlatform(active ? '' : chip)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-amber-500 text-black border-amber-400 font-semibold'
                          : 'bg-white/[0.05] border-white/10 text-white/75 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={planPlatform}
                onChange={(e) => setPlanPlatform(e.target.value)}
                placeholder={
                  planVenue === 'cinema'
                    ? 'e.g., IMAX, PVR, Local Multiplex...'
                    : 'e.g., Netflix, Prime Video...'
                }
                className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-amber-400/70"
              />
            </div>

            {/* Release date */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-white/60">
                  Release Date
                </label>
                {planReleaseDate && (
                  <button
                    type="button"
                    onClick={() => setPlanReleaseDate('')}
                    className="text-[11px] text-white/50 hover:text-amber-300 transition-colors"
                  >
                    Mark as TBA
                  </button>
                )}
              </div>
              <input
                type="date"
                value={planReleaseDate}
                onChange={(e) => setPlanReleaseDate(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400/70 [color-scheme:dark]"
              />
              {!planReleaseDate && (
                <p className="text-[11px] text-white/45">
                  Leave empty if the release date is not confirmed yet (shows as TBA).
                </p>
              )}
            </div>

            {/* Optional note */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-white/60">
                Note (Optional)
              </label>
              <input
                type="text"
                maxLength={80}
                value={planNote}
                onChange={(e) => setPlanNote(e.target.value)}
                placeholder="e.g., First day first show with friends"
                className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-amber-400/70"
              />
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between gap-2 pt-2">
              {existingUpcomingPlan ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    removeUpcomingPlan(item.id, type);
                    setPlanDialogOpen(false);
                  }}
                  className="gap-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/15"
                >
                  <Trash2 className="w-4 h-4" />
                  Remove
                </Button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPlanDialogOpen(false)}
                  className="border-white/15 bg-white/5 hover:bg-white/10"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleSaveUpcomingPlan}
                  className="bg-amber-500 hover:bg-amber-600 text-black font-semibold"
                >
                  {existingUpcomingPlan ? 'Update Plan' : 'Save Plan'}
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ScrollToTopButton />
    </MovieThemeScope>
  );
}
