'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { fetchEpisodeDetails, fetchSeasonDetails } from '@/lib/api';
import type {
  TMDBEpisodeDetails,
  TMDBEpisodeSummary,
  TMDBSeasonDetails,
  TMDBSeasonSummary,
} from '@/lib/tmdb';
import { useAppStore } from '@/lib/store';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { setWatchPosition } from '@/lib/cookies';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ImageGallery, { type GallerySection } from '@/components/image-gallery';
import LazyPosterImage from '@/components/lazy-poster-image';
import { useMovieTheme } from '@/components/movie-theme-scope';
import {
  Play,
  CheckCircle,
  Heart,
  Bookmark,
  Clock,
  Images,
  Users,
  Video,
  Film,
  Loader2,
} from '@/components/icons';

interface SeasonSelectorProps {
  tvId: number;
  seasons?: TMDBSeasonSummary[];
  showTitle?: string;
  posterPath?: string | null;
}

type SeasonSubTab = 'episodes' | 'gallery' | 'cast' | 'videos';

export default function SeasonSelector({
  tvId,
  seasons = [],
  showTitle,
  posterPath = null,
}: SeasonSelectorProps) {
  const router = useRouter();
  const { isActive: isMovieThemed } = useMovieTheme();
  const { getEpisodeState, setEpisodeState } = useAppStore();
  const { addToWatchHistory, addToCurrentlyWatching } = useBackendActions();

  const sortedSeasons = useMemo(() => {
    const valid = seasons.filter((s) => s.episode_count > 0 || s.season_number >= 0);
    // Keep Season 1+ first, put Season 0 (Specials) at the end
    return [...valid].sort((a, b) => {
      if (a.season_number === 0) return 1;
      if (b.season_number === 0) return -1;
      return a.season_number - b.season_number;
    });
  }, [seasons]);

  const initialSeason = sortedSeasons[0]?.season_number ?? 1;
  const [selectedSeason, setSelectedSeason] = useState(initialSeason);
  const [seasonDetails, setSeasonDetails] = useState<TMDBSeasonDetails | null>(null);
  const [seasonTab, setSeasonTab] = useState<SeasonSubTab>('episodes');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Episode Gallery / Full Details modal state
  const [activeEpisode, setActiveEpisode] = useState<TMDBEpisodeSummary | null>(null);
  const [episodeDetails, setEpisodeDetails] = useState<TMDBEpisodeDetails | null>(null);
  const [episodeLoading, setEpisodeLoading] = useState(false);

  // Video player modal for season / episode clips
  const [activeVideoKey, setActiveVideoKey] = useState<{ key: string; name: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadSeason = async () => {
      try {
        setLoading(true);
        setError('');
        setSeasonTab('episodes');
        const data = (await fetchSeasonDetails(tvId, selectedSeason)) as TMDBSeasonDetails;
        if (!cancelled) {
          setSeasonDetails(data);
        }
      } catch (err) {
        console.error('[SeasonSelector] Error loading season:', err);
        if (!cancelled) setError('Failed to load season details');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadSeason();
    return () => {
      cancelled = true;
    };
  }, [tvId, selectedSeason]);

  const openEpisodeModal = async (episode: TMDBEpisodeSummary) => {
    setActiveEpisode(episode);
    setEpisodeDetails(null);
    setEpisodeLoading(true);
    try {
      const details = (await fetchEpisodeDetails(
        tvId,
        selectedSeason,
        episode.episode_number
      )) as TMDBEpisodeDetails;
      setEpisodeDetails(details);
    } catch (err) {
      console.error('[SeasonSelector] Failed to fetch episode details:', err);
    } finally {
      setEpisodeLoading(false);
    }
  };

  const handlePlayEpisode = (seasonNum: number, episodeNum: number) => {
    const now = Date.now();
    setEpisodeState(tvId, seasonNum, episodeNum, { watchedAt: now });
    setWatchPosition(tvId, { season: seasonNum, episode: episodeNum });
    if (showTitle) {
      addToWatchHistory({
        id: tvId,
        type: 'tv',
        title: showTitle,
        poster_path: posterPath ?? null,
        watchedAt: now,
        season: seasonNum,
        episode: episodeNum,
      });
      addToCurrentlyWatching({
        id: tvId,
        type: 'tv',
        title: showTitle,
        poster_path: posterPath ?? null,
        startedAt: now,
        season: seasonNum,
        episode: episodeNum,
      });
    }
    router.push(`/player/tv/${tvId}?season=${seasonNum}&episode=${episodeNum}`);
  };

  const toggleEpisodeWatched = (seasonNum: number, episodeNum: number) => {
    const current = getEpisodeState(tvId, seasonNum, episodeNum);
    setEpisodeState(tvId, seasonNum, episodeNum, { watched: !current.watched });
  };

  const toggleEpisodeLiked = (seasonNum: number, episodeNum: number) => {
    const current = getEpisodeState(tvId, seasonNum, episodeNum);
    setEpisodeState(tvId, seasonNum, episodeNum, { liked: !current.liked });
  };

  const toggleEpisodeWatchlist = (seasonNum: number, episodeNum: number) => {
    const current = getEpisodeState(tvId, seasonNum, episodeNum);
    setEpisodeState(tvId, seasonNum, episodeNum, { inWatchlist: !current.inWatchlist });
  };

  const episodes = seasonDetails?.episodes ?? [];
  const seasonPosters = seasonDetails?.images?.posters ?? [];
  const seasonCast = seasonDetails?.credits?.cast ?? [];
  const seasonVideos = (seasonDetails?.videos?.results ?? []).filter(
    (v) => v.site === 'YouTube'
  );

  const seasonGallerySections: GallerySection[] = [
    {
      id: 'season-posters',
      label: 'Season Posters',
      aspect: 'poster',
      images: seasonPosters,
    },
  ];

  const episodeStills = episodeDetails?.images?.stills ?? [];
  const episodeVideos = (episodeDetails?.videos?.results ?? []).filter(
    (v) => v.site === 'YouTube'
  );
  const episodeGuestStars =
    episodeDetails?.credits?.guest_stars ?? activeEpisode?.guest_stars ?? [];
  const episodeCrew = (episodeDetails?.credits?.crew ?? activeEpisode?.crew ?? []).filter(
    (c) => c.job === 'Director' || c.job === 'Writer' || c.job === 'Teleplay'
  );

  const episodeGallerySections: GallerySection[] = [
    {
      id: 'episode-stills',
      label: 'Episode Stills',
      aspect: 'video',
      images:
        episodeStills.length > 0
          ? episodeStills
          : activeEpisode?.still_path
            ? [{ file_path: activeEpisode.still_path, width: 0, height: 0, aspect_ratio: 1.77 }]
            : [],
    },
  ];

  return (
    <div className="w-full space-y-6">
      {/* Season Selector Buttons */}
      <div>
        <h3 className="text-sm font-semibold text-muted-foreground mb-3">Select Season</h3>
        <div className="flex flex-wrap gap-2">
          {sortedSeasons.map((season) => {
            const isSelected = selectedSeason === season.season_number;
            return (
              <Button
                key={season.season_number}
                size="sm"
                onClick={() => setSelectedSeason(season.season_number)}
                variant={isSelected ? 'default' : 'outline'}
                className={`rounded-full whitespace-nowrap ${
                  isSelected
                    ? isMovieThemed
                      ? 'movie-accent-btn movie-theme-transition'
                      : 'bg-[#007AFF] hover:bg-[#0062cc] text-white border-[#007AFF]'
                    : isMovieThemed
                      ? 'movie-surface-chip hover:border-primary/65 movie-theme-transition'
                      : 'border-white/10 bg-white/5 text-white/80 hover:text-white'
                }`}
              >
                {season.name || `Season ${season.season_number}`}
                {season.episode_count > 0 && (
                  <span className="ml-1.5 opacity-70 text-[11px]">({season.episode_count})</span>
                )}
              </Button>
            );
          })}
        </div>
      </div>

      {/* Selected Season Info Header */}
      {!loading && seasonDetails && (
        <div
          className={`flex flex-col sm:flex-row gap-4 p-4 rounded-xl border ${
            isMovieThemed
              ? 'movie-card-tile movie-theme-transition'
              : 'border-white/10 bg-white/[0.03]'
          }`}
        >
          {seasonDetails.poster_path && (
            <div className="w-24 sm:w-28 shrink-0 aspect-[2/3] rounded-lg overflow-hidden bg-zinc-900">
              <LazyPosterImage
                posterPath={seasonDetails.poster_path}
                alt={seasonDetails.name}
              />
            </div>
          )}
          <div className="space-y-2 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-lg font-bold text-foreground">{seasonDetails.name}</h4>
              {seasonDetails.air_date && (
                <Badge variant="secondary" className="text-xs">
                  {seasonDetails.air_date.slice(0, 4)}
                </Badge>
              )}
              {typeof seasonDetails.vote_average === 'number' && seasonDetails.vote_average > 0 && (
                <Badge variant="outline" className="text-xs gap-1">
                  <span className="text-yellow-400">★</span>
                  {seasonDetails.vote_average.toFixed(1)}
                </Badge>
              )}
              <Badge variant="outline" className="text-xs">
                {episodes.length} Episodes
              </Badge>
            </div>
            {seasonDetails.overview && (
              <p className="text-sm text-muted-foreground leading-relaxed">
                {seasonDetails.overview}
              </p>
            )}
          </div>
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading season details...
        </div>
      )}
      {error && <div className="text-red-500 text-center py-8 text-sm">{error}</div>}

      {/* Season Sub-Tabs: Episodes | Season Gallery | Season Cast | Season Videos */}
      {!loading && !error && (
        <Tabs value={seasonTab} onValueChange={(v) => setSeasonTab(v as SeasonSubTab)}>
          <TabsList
            className={`rounded-xl p-1 gap-1 flex-wrap h-auto ${
              isMovieThemed ? 'movie-tab-list' : ''
            }`}
            style={isMovieThemed ? undefined : { background: 'rgba(255,255,255,0.06)' }}
          >
            <TabsTrigger
              value="episodes"
              className={`rounded-lg text-xs sm:text-sm gap-1.5 ${
                isMovieThemed
                  ? 'movie-tab-trigger'
                  : 'data-[state=active]:bg-[#007AFF] data-[state=active]:text-white'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              Episodes ({episodes.length})
            </TabsTrigger>
            <TabsTrigger
              value="gallery"
              className={`rounded-lg text-xs sm:text-sm gap-1.5 ${
                isMovieThemed
                  ? 'movie-tab-trigger'
                  : 'data-[state=active]:bg-[#007AFF] data-[state=active]:text-white'
              }`}
            >
              <Images className="w-3.5 h-3.5" />
              Season Gallery ({seasonPosters.length})
            </TabsTrigger>
            {seasonCast.length > 0 && (
              <TabsTrigger
                value="cast"
                className={`rounded-lg text-xs sm:text-sm gap-1.5 ${
                  isMovieThemed
                    ? 'movie-tab-trigger'
                    : 'data-[state=active]:bg-[#007AFF] data-[state=active]:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Season Cast ({seasonCast.length})
              </TabsTrigger>
            )}
            {seasonVideos.length > 0 && (
              <TabsTrigger
                value="videos"
                className={`rounded-lg text-xs sm:text-sm gap-1.5 ${
                  isMovieThemed
                    ? 'movie-tab-trigger'
                    : 'data-[state=active]:bg-[#007AFF] data-[state=active]:text-white'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                Videos ({seasonVideos.length})
              </TabsTrigger>
            )}
          </TabsList>

          {/* ── Episodes Tab ── */}
          <TabsContent value="episodes" className="mt-4">
            {episodes.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">
                No episodes available
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {episodes.map((episode) => {
                  const epState = getEpisodeState(tvId, selectedSeason, episode.episode_number);
                  const isWatched = !!epState.watched;
                  const isLiked = !!epState.liked;
                  const isInWatchlist = !!epState.inWatchlist;
                  const isInHistory = !!epState.watchedAt;

                  return (
                    <div
                      key={episode.episode_number}
                      className={`border rounded-xl overflow-hidden bg-card flex flex-col transition-colors ${
                        isWatched
                          ? 'border-green-600/50'
                          : isMovieThemed
                            ? 'border-border hover:border-primary/60 movie-theme-transition'
                            : 'border-white/10'
                      }`}
                    >
                      <div className="relative aspect-video bg-zinc-900 overflow-hidden">
                        {episode.still_path ? (
                          <img
                            src={`https://image.tmdb.org/t/p/w500${episode.still_path}`}
                            alt={episode.name}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-muted-foreground">
                            No Episode Still
                          </div>
                        )}
                        <div className="absolute top-2 left-2 bg-black/80 px-2 py-0.5 rounded-md text-xs font-semibold text-white">
                          E{episode.episode_number}
                        </div>
                        {typeof episode.vote_average === 'number' && episode.vote_average > 0 && (
                          <div className="absolute bottom-2 left-2 bg-black/80 px-2 py-0.5 rounded-md text-xs font-semibold text-white flex items-center gap-1">
                            <span className="text-yellow-400">★</span>
                            {episode.vote_average.toFixed(1)}
                          </div>
                        )}
                        {episode.runtime && (
                          <div className="absolute bottom-2 right-2 bg-black/80 px-2 py-0.5 rounded-md text-xs text-white/90">
                            {episode.runtime}m
                          </div>
                        )}
                        {isWatched && (
                          <div className="absolute top-2 right-2 bg-green-600/90 text-white text-[11px] font-semibold px-2 py-0.5 rounded-md flex items-center gap-1">
                            <CheckCircle className="w-3 h-3" /> Watched
                          </div>
                        )}
                      </div>

                      <div className="p-3.5 flex-1 flex flex-col gap-2.5">
                        <div>
                          <h4 className="font-semibold text-sm line-clamp-1 text-foreground">
                            {episode.episode_number}. {episode.name}
                          </h4>
                          {episode.air_date && (
                            <p className="text-xs text-muted-foreground mt-0.5">{episode.air_date}</p>
                          )}
                        </div>

                        {episode.overview && (
                          <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                            {episode.overview}
                          </p>
                        )}

                        {episode.guest_stars && episode.guest_stars.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {episode.guest_stars.slice(0, 3).map((guest) => (
                              <Link
                                key={guest.id}
                                href={`/person/${guest.id}`}
                                className={`text-[11px] px-2 py-0.5 rounded-full border transition-colors ${
                                  isMovieThemed
                                    ? 'movie-surface-chip hover:border-primary/65 hover:text-[var(--movie-link)]'
                                    : 'bg-white/5 hover:bg-blue-500/20 text-white/75 hover:text-blue-300 border-white/10'
                                }`}
                              >
                                {guest.name}
                              </Link>
                            ))}
                          </div>
                        )}

                        <div
                          className={`flex items-center gap-1.5 mt-auto pt-2 border-t ${
                            isMovieThemed ? 'border-border/60' : 'border-white/10'
                          }`}
                        >
                          <Button
                            size="sm"
                            onClick={() => handlePlayEpisode(selectedSeason, episode.episode_number)}
                            className={`flex-1 gap-1.5 h-8 text-xs ${
                              isMovieThemed
                                ? 'movie-primary-cta font-semibold'
                                : 'bg-red-600 hover:bg-red-700 text-white'
                            }`}
                          >
                            <Play
                              className={
                                isMovieThemed ? 'w-3.5 h-3.5 fill-current' : 'w-3.5 h-3.5 fill-white'
                              }
                            />
                            Play
                          </Button>

                          <Button
                            size="icon"
                            variant="outline"
                            className="h-8 w-8 shrink-0"
                            onClick={() => openEpisodeModal(episode)}
                            title="Episode Gallery & Cast"
                          >
                            <Images
                              className={`w-3.5 h-3.5 ${
                                isMovieThemed ? 'movie-themed-link' : 'text-blue-400'
                              }`}
                            />
                          </Button>

                          <Button
                            size="icon"
                            variant={isWatched ? 'default' : 'outline'}
                            className={`h-8 w-8 shrink-0 ${isWatched ? 'bg-green-600 hover:bg-green-700 text-white border-green-600' : ''}`}
                            onClick={() =>
                              toggleEpisodeWatched(selectedSeason, episode.episode_number)
                            }
                            title={isWatched ? 'Unmark Watched' : 'Mark as Watched'}
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                          </Button>

                          <Button
                            size="icon"
                            variant={isInWatchlist ? 'default' : 'outline'}
                            className={`h-8 w-8 shrink-0 ${isInWatchlist ? 'bg-purple-600 hover:bg-purple-700 text-white border-purple-600' : ''}`}
                            onClick={() =>
                              toggleEpisodeWatchlist(selectedSeason, episode.episode_number)
                            }
                            title={isInWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
                          >
                            <Bookmark className="w-3.5 h-3.5" />
                          </Button>

                          <Button
                            size="icon"
                            variant={isLiked ? 'default' : 'outline'}
                            className={`h-8 w-8 shrink-0 ${isLiked ? 'bg-red-600 hover:bg-red-700 text-white border-red-600' : ''}`}
                            onClick={() =>
                              toggleEpisodeLiked(selectedSeason, episode.episode_number)
                            }
                            title={isLiked ? 'Unlike Episode' : 'Like Episode'}
                          >
                            <Heart className="w-3.5 h-3.5" fill={isLiked ? 'currentColor' : 'none'} />
                          </Button>

                          {isInHistory && (
                            <span
                              title="Recently played"
                              className={isMovieThemed ? 'movie-themed-link' : 'text-blue-400'}
                            >
                              <Clock className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* ── Season Image Gallery Tab ── */}
          <TabsContent value="gallery" className="mt-4">
            <ImageGallery
              sections={seasonGallerySections}
              emptyMessage="No posters available for this season."
            />
          </TabsContent>

          {/* ── Season Cast Tab ── */}
          <TabsContent value="cast" className="mt-4">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {seasonCast.slice(0, 20).map((actor) => (
                <Link
                  key={actor.id}
                  href={`/person/${actor.id}`}
                  className={`group block rounded-xl overflow-hidden border transition-transform duration-200 hover:-translate-y-0.5 text-center media-card-contain ${
                    isMovieThemed
                      ? 'movie-card-tile movie-theme-transition'
                      : 'border-white/10 bg-white/[0.03] hover:border-blue-500/50'
                  }`}
                >
                  <div className="relative aspect-[2/3] w-full overflow-hidden bg-zinc-900">
                    <LazyPosterImage posterPath={actor.profile_path} alt={actor.name} />
                  </div>
                  <div className="p-2.5">
                    <p
                      className={`font-semibold text-xs sm:text-sm line-clamp-1 ${
                        isMovieThemed
                          ? 'text-foreground group-hover:text-[var(--movie-link)] transition-colors'
                          : 'group-hover:text-blue-400'
                      }`}
                    >
                      {actor.name}
                    </p>
                    {actor.character && (
                      <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                        {actor.character}
                      </p>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </TabsContent>

          {/* ── Season Videos Tab ── */}
          <TabsContent value="videos" className="mt-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {seasonVideos.map((video) => (
                <button
                  key={video.id}
                  type="button"
                  onClick={() => setActiveVideoKey({ key: video.key, name: video.name })}
                  className={`group rounded-xl overflow-hidden border text-left transition-transform duration-200 hover:-translate-y-0.5 ${
                    isMovieThemed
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
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                      <div
                        className={`p-3 rounded-full shadow-lg ${
                          isMovieThemed ? 'movie-accent-btn' : 'bg-red-600/90'
                        }`}
                      >
                        <Play
                          className={
                            isMovieThemed ? 'w-5 h-5 fill-current' : 'w-5 h-5 text-white fill-white'
                          }
                        />
                      </div>
                    </div>
                    <Badge className="absolute top-2 left-2 bg-black/75 text-white text-[11px]">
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
          </TabsContent>
        </Tabs>
      )}

      {/* Episode Gallery & Guest Stars Modal */}
      <Dialog
        open={Boolean(activeEpisode)}
        onOpenChange={(open) => {
          if (!open) {
            setActiveEpisode(null);
            setEpisodeDetails(null);
          }
        }}
      >
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <span>
                S{selectedSeason} E{activeEpisode?.episode_number}: {activeEpisode?.name}
              </span>
              {activeEpisode?.runtime && (
                <Badge variant="secondary" className="text-xs">
                  {activeEpisode.runtime} min
                </Badge>
              )}
              {typeof activeEpisode?.vote_average === 'number' &&
                activeEpisode.vote_average > 0 && (
                  <Badge variant="outline" className="text-xs">
                    ★ {activeEpisode.vote_average.toFixed(1)}
                  </Badge>
                )}
            </DialogTitle>
          </DialogHeader>

          {episodeLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin" /> Loading episode gallery &amp; credits...
            </div>
          ) : (
            <div className="space-y-6">
              {activeEpisode?.overview && (
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {activeEpisode.overview}
                </p>
              )}

              {/* Episode Stills Gallery */}
              <div className="space-y-3">
                <h4 className="font-semibold text-sm flex items-center gap-2">
                  <Images
                    className={`w-4 h-4 ${isMovieThemed ? 'movie-themed-link' : 'text-blue-400'}`}
                  />
                  Episode Image Gallery ({episodeGallerySections[0].images.length})
                </h4>
                <ImageGallery
                  sections={episodeGallerySections}
                  emptyMessage="No episode stills available."
                />
              </div>

              {/* Episode Director / Writer */}
              {episodeCrew.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-semibold text-sm">Directed &amp; Written By</h4>
                  <div className="flex flex-wrap gap-2">
                    {episodeCrew.map((member, idx) => (
                      <Link
                        key={`${member.id}-${member.job}-${idx}`}
                        href={`/person/${member.id}`}
                        className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                          isMovieThemed
                            ? 'movie-surface-chip hover:border-primary/65 hover:text-[var(--movie-link)]'
                            : 'bg-white/5 hover:bg-blue-500/20 border-white/10'
                        }`}
                      >
                        <span
                          className={`font-medium ${
                            isMovieThemed ? 'text-foreground' : 'text-white'
                          }`}
                        >
                          {member.name}
                        </span>
                        {member.job && (
                          <span className="text-muted-foreground"> • {member.job}</span>
                        )}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Guest Stars */}
              {episodeGuestStars.length > 0 && (
                <div className="space-y-3">
                  <h4 className="font-semibold text-sm flex items-center gap-2">
                    <Users
                      className={`w-4 h-4 ${
                        isMovieThemed ? 'movie-themed-link' : 'text-purple-400'
                      }`}
                    />
                    Guest Stars ({episodeGuestStars.length})
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {episodeGuestStars.slice(0, 12).map((guest) => (
                      <Link
                        key={guest.id}
                        href={`/person/${guest.id}`}
                        className={`group rounded-xl overflow-hidden border text-center ${
                          isMovieThemed
                            ? 'movie-card-tile movie-theme-transition'
                            : 'border-white/10 bg-white/[0.03] hover:border-blue-500/50'
                        }`}
                      >
                        <div className="aspect-[2/3] bg-zinc-900 overflow-hidden">
                          <LazyPosterImage posterPath={guest.profile_path} alt={guest.name} />
                        </div>
                        <div className="p-2">
                          <p
                            className={`text-xs font-semibold line-clamp-1 ${
                              isMovieThemed
                                ? 'text-foreground group-hover:text-[var(--movie-link)] transition-colors'
                                : 'group-hover:text-blue-400'
                            }`}
                          >
                            {guest.name}
                          </p>
                          {guest.character && (
                            <p className="text-[11px] text-muted-foreground line-clamp-1">
                              {guest.character}
                            </p>
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Episode Videos */}
              {episodeVideos.length > 0 && (
                <div className="space-y-3">
                  <h4 className="font-semibold text-sm flex items-center gap-2">
                    <Video
                      className={`w-4 h-4 ${isMovieThemed ? 'movie-themed-link' : 'text-red-400'}`}
                    />
                    Episode Clips ({episodeVideos.length})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {episodeVideos.map((video) => (
                      <button
                        key={video.id}
                        type="button"
                        onClick={() => setActiveVideoKey({ key: video.key, name: video.name })}
                        className={`rounded-xl overflow-hidden border text-left ${
                          isMovieThemed
                            ? 'movie-card-tile movie-theme-transition'
                            : 'border-white/10 bg-zinc-900 hover:border-blue-500/50'
                        }`}
                      >
                        <div className="relative aspect-video">
                          <img
                            src={`https://img.youtube.com/vi/${video.key}/hqdefault.jpg`}
                            alt={video.name}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                            <div
                              className={
                                isMovieThemed ? 'movie-accent-btn p-2.5 rounded-full shadow-lg' : ''
                              }
                            >
                              <Play
                                className={
                                  isMovieThemed
                                    ? 'w-5 h-5 fill-current'
                                    : 'w-7 h-7 text-white fill-white'
                                }
                              />
                            </div>
                          </div>
                        </div>
                        <p className="p-2.5 text-xs font-medium line-clamp-1 text-foreground">
                          {video.name}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* YouTube Clip Modal */}
      <Dialog
        open={Boolean(activeVideoKey)}
        onOpenChange={(open) => {
          if (!open) setActiveVideoKey(null);
        }}
      >
        <DialogContent className="max-w-4xl p-2 sm:p-4">
          <DialogHeader className="px-2">
            <DialogTitle>{activeVideoKey?.name}</DialogTitle>
          </DialogHeader>
          {activeVideoKey && (
            <div className="w-full aspect-video overflow-hidden rounded-lg">
              <iframe
                src={`https://www.youtube.com/embed/${activeVideoKey.key}?autoplay=1&rel=0`}
                title={activeVideoKey.name}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
