'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import type { TMDBPerson, TMDBPersonCredit } from '@/lib/tmdb';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import Header from '@/components/header';
import ScrollToTopButton from '@/components/scroll-to-top';
import LazyPosterImage from '@/components/lazy-poster-image';
import VirtualMediaGrid from '@/components/virtual-media-grid';
import MediaCard, { type MediaCardData } from '@/components/media-card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { applyBrowserMetadata } from '@/lib/browser-metadata';
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Film,
  Tv,
  Clapperboard,
  Flame,
  Clock,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Camera,
} from 'lucide-react';

type FilmographyFilter = 'all' | 'movie' | 'tv' | 'crew';
type FilmographySort = 'popular' | 'newest';

interface PersonClientProps {
  person: TMDBPerson;
}

function formatDate(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function calculateAge(birthday?: string | null, deathday?: string | null): number | null {
  if (!birthday) return null;
  const birth = new Date(`${birthday}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return null;
  const end = deathday ? new Date(`${deathday}T00:00:00`) : new Date();
  if (Number.isNaN(end.getTime())) return null;
  let age = end.getFullYear() - birth.getFullYear();
  const monthDiff = end.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && end.getDate() < birth.getDate())) {
    age--;
  }
  return age >= 0 ? age : null;
}

function getCreditDate(credit: TMDBPersonCredit): string {
  return credit.release_date || credit.first_air_date || '';
}

function getCreditTitle(credit: TMDBPersonCredit): string {
  return credit.title || credit.name || 'Untitled';
}

function dedupeCredits(credits: TMDBPersonCredit[]): TMDBPersonCredit[] {
  const map = new Map<string, TMDBPersonCredit>();
  for (const credit of credits) {
    if (credit.media_type !== 'movie' && credit.media_type !== 'tv') continue;
    const key = `${credit.media_type}-${credit.id}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, credit);
    } else {
      // Combine multiple roles/jobs on the same title cleanly
      const existingRole = existing.character || existing.job || '';
      const nextRole = credit.character || credit.job || '';
      if (nextRole && !existingRole.includes(nextRole)) {
        const combined = existingRole ? `${existingRole}, ${nextRole}` : nextRole;
        map.set(key, {
          ...existing,
          character: existing.character ? combined : existing.character,
          job: existing.job ? combined : existing.job,
        });
      }
    }
  }
  return Array.from(map.values());
}

export default function PersonClient({ person }: PersonClientProps) {
  const {
    favorites,
    alreadyWatched,
    watchlist,
    addFavorite,
    removeFavorite,
    addToAlreadyWatched,
    removeFromAlreadyWatched,
    addToWatchlist,
    removeFromWatchlist,
  } = useBackendActions();

  const [filter, setFilter] = useState<FilmographyFilter>('all');
  const [sortBy, setSortBy] = useState<FilmographySort>('popular');
  const [bioExpanded, setBioExpanded] = useState(false);

  const heroRef = useRef<HTMLDivElement>(null);
  const gridWrapperRef = useRef<HTMLDivElement>(null);
  const hasMountedFilterRef = useRef(false);

  useEffect(() => {
    applyBrowserMetadata({ title: person.name, emoji: '🎭' });
  }, [person.name]);

  // Smooth GSAP hero reveal
  useEffect(() => {
    const el = heroRef.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tween = gsap.fromTo(
      el,
      { opacity: 0, y: 14 },
      { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out', clearProps: 'transform,opacity' }
    );
    return () => {
      tween.kill();
    };
  }, [person.id]);

  // Smooth GSAP transition when changing filmography filter/sort
  useEffect(() => {
    if (!hasMountedFilterRef.current) {
      hasMountedFilterRef.current = true;
      return;
    }
    const el = gridWrapperRef.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tween = gsap.fromTo(
      el,
      { opacity: 0.35, y: 8 },
      { opacity: 1, y: 0, duration: 0.28, ease: 'power2.out', clearProps: 'transform,opacity' }
    );
    return () => {
      tween.kill();
    };
  }, [filter, sortBy]);

  const castCredits = useMemo(
    () => dedupeCredits(person.combined_credits?.cast ?? []),
    [person.combined_credits?.cast]
  );

  const crewCredits = useMemo(
    () => dedupeCredits(person.combined_credits?.crew ?? []),
    [person.combined_credits?.crew]
  );

  const allCastAndCrewMap = useMemo(() => {
    const map = new Map<string, TMDBPersonCredit>();
    for (const c of [...castCredits, ...crewCredits]) {
      const key = `${c.media_type}-${c.id}`;
      if (!map.has(key)) map.set(key, c);
    }
    return map;
  }, [castCredits, crewCredits]);

  // Top "Known For" highlights (prioritizing postered titles with strong vote_count + popularity)
  const knownFor = useMemo(() => {
    const pool = castCredits.length > 0 ? castCredits : crewCredits;
    return [...pool]
      .filter((c) => Boolean(c.poster_path))
      .sort((a, b) => {
        const scoreA = (a.vote_count ?? 0) * 0.4 + (a.popularity ?? 0) * 10;
        const scoreB = (b.vote_count ?? 0) * 0.4 + (b.popularity ?? 0) * 10;
        return scoreB - scoreA;
      })
      .slice(0, 8);
  }, [castCredits, crewCredits]);

  const movieCount = useMemo(
    () => castCredits.filter((c) => c.media_type === 'movie').length,
    [castCredits]
  );
  const tvCount = useMemo(
    () => castCredits.filter((c) => c.media_type === 'tv').length,
    [castCredits]
  );

  const filteredCredits = useMemo(() => {
    let list: TMDBPersonCredit[];
    if (filter === 'crew') {
      list = [...crewCredits];
    } else if (filter === 'movie') {
      list = castCredits.filter((c) => c.media_type === 'movie');
    } else if (filter === 'tv') {
      list = castCredits.filter((c) => c.media_type === 'tv');
    } else {
      list = [...castCredits];
    }

    if (sortBy === 'newest') {
      list.sort((a, b) => getCreditDate(b).localeCompare(getCreditDate(a)));
    } else {
      list.sort((a, b) => {
        const scoreA = (a.popularity ?? 0) * 10 + (a.vote_count ?? 0) * 0.25;
        const scoreB = (b.popularity ?? 0) * 10 + (b.vote_count ?? 0) * 0.25;
        return scoreB - scoreA;
      });
    }

    return list.map<MediaCardData>((credit) => {
      const role = filter === 'crew' ? credit.job || credit.department : credit.character;
      const year = getCreditDate(credit).slice(0, 4);
      return {
        id: credit.id,
        media_type: credit.media_type,
        title: getCreditTitle(credit),
        poster_path: credit.poster_path,
        vote_average: credit.vote_average ?? 0,
        dateLabel: role ? `${year ? `${year} • ` : ''}${role}` : year,
      };
    });
  }, [castCredits, crewCredits, filter, sortBy]);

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

  const handleToggleFavorite = useCallback(
    (id: number, type: 'movie' | 'tv') => {
      const key = `${type}-${id}`;
      const credit = allCastAndCrewMap.get(key);
      if (!credit) return;
      if (favoriteKeys.has(key)) {
        removeFavorite(id, type);
      } else {
        addFavorite({
          id,
          type,
          title: getCreditTitle(credit),
          poster_path: credit.poster_path,
          overview: credit.overview || '',
          vote_average: credit.vote_average ?? 0,
          date: getCreditDate(credit),
        });
      }
    },
    [allCastAndCrewMap, favoriteKeys, addFavorite, removeFavorite]
  );

  const handleToggleWatched = useCallback(
    (id: number, type: 'movie' | 'tv') => {
      const key = `${type}-${id}`;
      const credit = allCastAndCrewMap.get(key);
      if (!credit) return;
      if (watchedKeys.has(key)) {
        removeFromAlreadyWatched(id, type);
      } else {
        addToAlreadyWatched({
          id,
          type,
          title: getCreditTitle(credit),
          poster_path: credit.poster_path,
          addedAt: Date.now(),
        });
      }
    },
    [allCastAndCrewMap, watchedKeys, addToAlreadyWatched, removeFromAlreadyWatched]
  );

  const handleToggleWatchlist = useCallback(
    (id: number, type: 'movie' | 'tv') => {
      const key = `${type}-${id}`;
      const credit = allCastAndCrewMap.get(key);
      if (!credit) return;
      if (watchlistKeys.has(key)) {
        removeFromWatchlist(id, type);
      } else {
        addToWatchlist({
          id,
          type,
          title: getCreditTitle(credit),
          poster_path: credit.poster_path,
          addedAt: Date.now(),
        });
      }
    },
    [allCastAndCrewMap, watchlistKeys, addToWatchlist, removeFromWatchlist]
  );

  const getItemKey = useCallback((item: MediaCardData) => `${item.media_type}-${item.id}`, []);

  const renderCard = useCallback(
    (item: MediaCardData, index: number) => {
      const key = `${item.media_type}-${item.id}`;
      return (
        <MediaCard
          item={item}
          isFav={favoriteKeys.has(key)}
          isWatched={watchedKeys.has(key)}
          inWatchlist={watchlistKeys.has(key)}
          priority={index < 4}
          onToggleFavorite={handleToggleFavorite}
          onToggleWatched={handleToggleWatched}
          onToggleWatchlist={handleToggleWatchlist}
        />
      );
    },
    [
      favoriteKeys,
      watchedKeys,
      watchlistKeys,
      handleToggleFavorite,
      handleToggleWatched,
      handleToggleWatchlist,
    ]
  );

  const birthdayFormatted = formatDate(person.birthday);
  const deathdayFormatted = formatDate(person.deathday);
  const age = calculateAge(person.birthday, person.deathday);
  const biography = person.biography?.trim() || '';
  const isLongBio = biography.length > 420;
  const photos = (person.images?.profiles ?? []).slice(0, 12);

  const externalLinks = [
    person.external_ids?.imdb_id
      ? { label: 'IMDb', href: `https://www.imdb.com/name/${person.external_ids.imdb_id}` }
      : null,
    person.external_ids?.instagram_id
      ? { label: 'Instagram', href: `https://www.instagram.com/${person.external_ids.instagram_id}` }
      : null,
    person.external_ids?.twitter_id
      ? { label: 'X / Twitter', href: `https://x.com/${person.external_ids.twitter_id}` }
      : null,
    person.external_ids?.facebook_id
      ? { label: 'Facebook', href: `https://www.facebook.com/${person.external_ids.facebook_id}` }
      : null,
    person.homepage ? { label: 'Website', href: person.homepage } : null,
  ].filter(Boolean) as Array<{ label: string; href: string }>;

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto px-4 py-6 sm:py-8 space-y-8">
        <Button asChild variant="ghost" size="sm" className="gap-2 -ml-2">
          <Link href="/">
            <ArrowLeft className="w-4 h-4" /> Back to Home
          </Link>
        </Button>

        {/* ── Actor Hero Profile ──────────────────────────────── */}
        <div ref={heroRef} className="grid grid-cols-1 md:grid-cols-4 gap-6 sm:gap-8">
          <div className="md:col-span-1">
            <div className="relative aspect-[2/3] w-48 sm:w-56 md:w-full mx-auto rounded-2xl overflow-hidden shadow-2xl border border-white/10 bg-zinc-900">
              <LazyPosterImage posterPath={person.profile_path} alt={person.name} priority />
            </div>
          </div>

          <div className="md:col-span-3 space-y-5">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                {person.known_for_department && (
                  <Badge variant="secondary" className="rounded-full">
                    {person.known_for_department}
                  </Badge>
                )}
                <Badge variant="outline" className="rounded-full text-xs">
                  {castCredits.length} Credits
                </Badge>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">{person.name}</h1>
            </div>

            {/* Personal Metadata */}
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              {birthdayFormatted && (
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>
                    Born {birthdayFormatted}
                    {age !== null && !deathdayFormatted ? ` (Age ${age})` : ''}
                  </span>
                </div>
              )}
              {deathdayFormatted && (
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-zinc-400 shrink-0" />
                  <span>
                    Died {deathdayFormatted}
                    {age !== null ? ` (Aged ${age})` : ''}
                  </span>
                </div>
              )}
              {person.place_of_birth && (
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-pink-400 shrink-0" />
                  <span>{person.place_of_birth}</span>
                </div>
              )}
            </div>

            {/* External / Social Links */}
            {externalLinks.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {externalLinks.map((link) => (
                  <Button
                    key={link.label}
                    asChild
                    size="sm"
                    variant="outline"
                    className="rounded-full gap-1.5 border-white/10 bg-white/5 hover:bg-white/10"
                  >
                    <a href={link.href} target="_blank" rel="noopener noreferrer">
                      {link.label}
                      <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                    </a>
                  </Button>
                ))}
              </div>
            )}

            {/* Biography */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg">Biography</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {biography ? (
                  <>
                    <p
                      className={`text-sm sm:text-base text-muted-foreground leading-relaxed whitespace-pre-line ${
                        !bioExpanded && isLongBio ? 'line-clamp-5' : ''
                      }`}
                    >
                      {biography}
                    </p>
                    {isLongBio && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setBioExpanded((prev) => !prev)}
                        className="px-0 h-auto text-blue-400 hover:text-blue-300 hover:bg-transparent gap-1"
                      >
                        {bioExpanded ? (
                          <>
                            Show less <ChevronUp className="w-4 h-4" />
                          </>
                        ) : (
                          <>
                            Read full biography <ChevronDown className="w-4 h-4" />
                          </>
                        )}
                      </Button>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No biography available for {person.name} on TMDB.
                  </p>
                )}

                {person.also_known_as && person.also_known_as.length > 0 && (
                  <div className="pt-3 border-t border-border/60">
                    <p className="text-xs font-medium text-muted-foreground mb-1.5">Also Known As</p>
                    <div className="flex flex-wrap gap-1.5">
                      {person.also_known_as.slice(0, 6).map((alias) => (
                        <span
                          key={alias}
                          className="text-xs px-2.5 py-0.5 rounded-full bg-white/5 text-white/70 border border-white/10"
                        >
                          {alias}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* ── Known For Strip ──────────────────────────────────── */}
        {knownFor.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-yellow-400" />
              Known For
            </h2>
            <div className="flex gap-3 sm:gap-4 overflow-x-auto pb-2 snap-x">
              {knownFor.map((credit) => {
                const creditTitle = getCreditTitle(credit);
                return (
                  <Link
                    key={`kf-${credit.media_type}-${credit.id}`}
                    href={`/detail/${credit.media_type}/${credit.id}`}
                    className="group shrink-0 w-32 sm:w-40 snap-start rounded-xl overflow-hidden border border-white/10 bg-zinc-900/70 hover:border-blue-500/50 transition-transform duration-200 hover:-translate-y-1 media-card-contain"
                  >
                    <div className="relative aspect-[2/3] w-full overflow-hidden">
                      <LazyPosterImage
                        posterPath={credit.poster_path}
                        alt={creditTitle}
                        className="md:group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute bottom-1.5 left-1.5 bg-black/80 px-1.5 py-0.5 rounded text-[11px] font-semibold text-white flex items-center gap-1">
                        <span className="text-yellow-400">★</span>
                        {(credit.vote_average ?? 0).toFixed(1)}
                      </div>
                    </div>
                    <div className="p-2">
                      <p className="text-xs font-semibold line-clamp-1 group-hover:text-blue-400 transition-colors">
                        {creditTitle}
                      </p>
                      {credit.character && (
                        <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                          {credit.character}
                        </p>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* ── Photos Strip ─────────────────────────────────────── */}
        {photos.length > 1 && (
          <section className="space-y-4">
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Camera className="w-5 h-5 text-blue-400" />
              Photos ({photos.length})
            </h2>
            <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
              {photos.map((photo) => (
                <div
                  key={photo.file_path}
                  className="shrink-0 w-28 sm:w-36 aspect-[2/3] rounded-xl overflow-hidden border border-white/10 bg-zinc-900 snap-start media-card-contain"
                >
                  <LazyPosterImage posterPath={photo.file_path} alt={person.name} />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── Full Filmography (Virtualized 4/3/2 Grid) ────────── */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h2 className="text-2xl font-bold">
              Filmography ({filteredCredits.length})
            </h2>

            {/* Sort toggle */}
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant={sortBy === 'popular' ? 'default' : 'outline'}
                onClick={() => setSortBy('popular')}
                className={`rounded-full gap-1.5 ${
                  sortBy === 'popular'
                    ? 'bg-[#007AFF] hover:bg-[#0062cc] text-white border-[#007AFF]'
                    : 'border-white/10 bg-white/5 text-white/75 hover:text-white'
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                Popular
              </Button>
              <Button
                size="sm"
                variant={sortBy === 'newest' ? 'default' : 'outline'}
                onClick={() => setSortBy('newest')}
                className={`rounded-full gap-1.5 ${
                  sortBy === 'newest'
                    ? 'bg-[#007AFF] hover:bg-[#0062cc] text-white border-[#007AFF]'
                    : 'border-white/10 bg-white/5 text-white/75 hover:text-white'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                Newest
              </Button>
            </div>
          </div>

          {/* Filter pills */}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={filter === 'all' ? 'default' : 'outline'}
              onClick={() => setFilter('all')}
              className={`rounded-full gap-1.5 ${
                filter === 'all'
                  ? 'bg-[#007AFF] hover:bg-[#0062cc] text-white border-[#007AFF]'
                  : 'border-white/10 bg-white/5 text-white/75 hover:text-white'
              }`}
            >
              All ({castCredits.length})
            </Button>
            <Button
              size="sm"
              variant={filter === 'movie' ? 'default' : 'outline'}
              onClick={() => setFilter('movie')}
              className={`rounded-full gap-1.5 ${
                filter === 'movie'
                  ? 'bg-[#007AFF] hover:bg-[#0062cc] text-white border-[#007AFF]'
                  : 'border-white/10 bg-white/5 text-white/75 hover:text-white'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              Movies ({movieCount})
            </Button>
            <Button
              size="sm"
              variant={filter === 'tv' ? 'default' : 'outline'}
              onClick={() => setFilter('tv')}
              className={`rounded-full gap-1.5 ${
                filter === 'tv'
                  ? 'bg-[#007AFF] hover:bg-[#0062cc] text-white border-[#007AFF]'
                  : 'border-white/10 bg-white/5 text-white/75 hover:text-white'
              }`}
            >
              <Tv className="w-3.5 h-3.5" />
              TV Shows ({tvCount})
            </Button>
            {crewCredits.length > 0 && (
              <Button
                size="sm"
                variant={filter === 'crew' ? 'default' : 'outline'}
                onClick={() => setFilter('crew')}
                className={`rounded-full gap-1.5 ${
                  filter === 'crew'
                    ? 'bg-[#007AFF] hover:bg-[#0062cc] text-white border-[#007AFF]'
                    : 'border-white/10 bg-white/5 text-white/75 hover:text-white'
                }`}
              >
                <Clapperboard className="w-3.5 h-3.5" />
                Crew ({crewCredits.length})
              </Button>
            )}
          </div>

          <div ref={gridWrapperRef}>
            {filteredCredits.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground text-sm">
                No titles found in this category.
              </div>
            ) : (
              <VirtualMediaGrid
                items={filteredCredits}
                getItemKey={getItemKey}
                renderItem={renderCard}
                resetKey={`person-${person.id}-${filter}-${sortBy}`}
              />
            )}
          </div>
        </section>
      </main>

      <ScrollToTopButton />
    </div>
  );
}
