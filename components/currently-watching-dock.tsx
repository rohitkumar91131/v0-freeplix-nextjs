'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import gsap from 'gsap';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import { getWatchPosition } from '@/lib/cookies';
import {
  Play,
  CheckCircle,
  X,
  Film,
  Tv,
  ChevronRight,
  History,
} from '@/components/icons';
import { useMovieTheme } from '@/components/movie-theme-scope';

interface ActiveWatchingEntry {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  startedAt: number;
  season?: number;
  episode?: number;
}

interface CurrentlyWatchingDockProps {
  /**
   * When true (Home page), displays the full "Currently Watching" bar at the top
   * and collapses into the compact floating dot once the user scrolls down.
   * When false (other pages), renders only the compact floating dot.
   */
  showTopBar?: boolean;
}

const SCROLL_COLLAPSE_THRESHOLD = 96;

function buildResumeHref(item: ActiveWatchingEntry): string {
  if (item.type === 'tv' && item.season && item.episode) {
    return `/player/tv/${item.id}?season=${item.season}&episode=${item.episode}`;
  }
  return `/player/${item.type}/${item.id}`;
}

export default function CurrentlyWatchingDock({
  showTopBar = false,
}: CurrentlyWatchingDockProps) {
  const { isActive: isMovieThemed } = useMovieTheme();
  const {
    currentlyWatching,
    watchHistory,
    alreadyWatched,
    dismissedWatchingKeys,
    addToCurrentlyWatching,
    removeFromCurrentlyWatching,
    addToAlreadyWatched,
  } = useBackendActions();

  const [hydrated, setHydrated] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isDotExpanded, setIsDotExpanded] = useState(false);

  const dotRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHydrated(true);
  }, []);

  // Track window scroll to collapse top bar into the compact dot
  useEffect(() => {
    if (!showTopBar) {
      setIsScrolled(true);
      return;
    }

    let rafId: number | null = null;
    const updateScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const scrolled = window.scrollY >= SCROLL_COLLAPSE_THRESHOLD;
        setIsScrolled(scrolled);
        if (!scrolled) {
          setIsDotExpanded(false);
        }
      });
    };

    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [showTopBar]);

  // Close expanded dot panel on Escape
  useEffect(() => {
    if (!isDotExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDotExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDotExpanded]);

  // Merge explicit currentlyWatching items + recent unfinished watchHistory items
  const activeItems = useMemo<ActiveWatchingEntry[]>(() => {
    if (!hydrated) return [];

    const watchedSet = new Set(
      alreadyWatched.map((w) => `${w.type}-${String(w.id)}`)
    );
    const dismissedSet = new Set(dismissedWatchingKeys);
    const seen = new Set<string>();
    const list: ActiveWatchingEntry[] = [];

    const enrichPosition = (entry: ActiveWatchingEntry): ActiveWatchingEntry => {
      if (entry.type === 'tv' && (!entry.season || !entry.episode)) {
        const cookiePos = getWatchPosition(entry.id);
        if (cookiePos?.season && cookiePos?.episode) {
          return { ...entry, season: cookiePos.season, episode: cookiePos.episode };
        }
      }
      return entry;
    };

    for (const item of currentlyWatching) {
      const key = `${item.type}-${String(item.id)}`;
      if (seen.has(key) || watchedSet.has(key)) continue;
      seen.add(key);
      list.push(enrichPosition(item));
    }

    for (const hist of watchHistory) {
      if (list.length >= 6) break;
      const key = `${hist.type}-${String(hist.id)}`;
      if (seen.has(key) || watchedSet.has(key) || dismissedSet.has(key)) continue;
      seen.add(key);
      list.push(
        enrichPosition({
          id: hist.id,
          type: hist.type,
          title: hist.title,
          poster_path: hist.poster_path,
          startedAt: hist.watchedAt,
          season: hist.season,
          episode: hist.episode,
        })
      );
    }

    return list.slice(0, 6);
  }, [hydrated, currentlyWatching, watchHistory, alreadyWatched, dismissedWatchingKeys]);

  const showFloatingDot = activeItems.length > 0 && (isScrolled || !showTopBar);

  // Smooth GSAP entrance/exit for the floating dot
  useEffect(() => {
    const el = dotRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.style.opacity = showFloatingDot && !isDotExpanded ? '1' : '0';
      el.style.pointerEvents = showFloatingDot && !isDotExpanded ? 'auto' : 'none';
      return;
    }

    const visible = showFloatingDot && !isDotExpanded;
    gsap.to(el, {
      opacity: visible ? 1 : 0,
      scale: visible ? 1 : 0.65,
      y: visible ? 0 : -10,
      duration: visible ? 0.28 : 0.18,
      ease: visible ? 'back.out(1.7)' : 'power2.in',
      overwrite: 'auto',
      pointerEvents: visible ? 'auto' : 'none',
    });
  }, [showFloatingDot, isDotExpanded]);

  // Smooth GSAP expansion when tapping the dot
  useEffect(() => {
    if (!isDotExpanded) return;
    const panel = panelRef.current;
    if (!panel || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const tween = gsap.fromTo(
      panel,
      { opacity: 0, scale: 0.86, y: -8 },
      { opacity: 1, scale: 1, y: 0, duration: 0.28, ease: 'power3.out' }
    );
    return () => {
      tween.kill();
    };
  }, [isDotExpanded]);

  if (!hydrated || activeItems.length === 0) {
    return null;
  }

  const primaryItem = activeItems[0];
  const primaryPoster = getTMDBImageUrl(primaryItem.poster_path, 'w185');

  const handleMarkDone = (item: ActiveWatchingEntry) => {
    addToAlreadyWatched({
      id: item.id,
      type: item.type,
      title: item.title,
      poster_path: item.poster_path,
      addedAt: Date.now(),
    });
    if (activeItems.length <= 1) {
      setIsDotExpanded(false);
    }
  };

  const handleDismiss = (item: ActiveWatchingEntry) => {
    removeFromCurrentlyWatching(item.id, item.type);
    if (activeItems.length <= 1) {
      setIsDotExpanded(false);
    }
  };

  const handleResumeClick = (item: ActiveWatchingEntry) => {
    addToCurrentlyWatching({
      ...item,
      startedAt: Date.now(),
    });
    setIsDotExpanded(false);
  };

  return (
    <>
      {/* ── Top-of-Home "Currently Watching" Strip ─────────────────────────── */}
      {showTopBar && (
        <section
          aria-label="Currently watching"
          className={`mb-5 transition-all duration-300 ${
            isScrolled
              ? 'opacity-40 scale-[0.985] pointer-events-none'
              : 'opacity-100 scale-100'
          }`}
        >
          <div className="rounded-2xl border border-white/10 bg-[#151519]/85 backdrop-blur-xl px-3.5 py-3 sm:px-4 sm:py-3.5 shadow-[0_10px_32px_rgba(0,0,0,0.35)]">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
                </span>
                <span className="text-xs font-semibold uppercase tracking-wider text-white/85">
                  Watching Now
                </span>
                {activeItems.length > 1 && (
                  <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-[#0A84FF]/20 text-[#60A5FA] border border-[#0A84FF]/30 leading-none">
                    {activeItems.length}
                  </span>
                )}
              </div>

              <Link
                href="/history"
                className="text-[11px] font-medium text-white/50 hover:text-white transition-colors inline-flex items-center gap-1 shrink-0"
              >
                History
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
              {activeItems.map((item) => {
                const poster = getTMDBImageUrl(item.poster_path, 'w185');
                const resumeHref = buildResumeHref(item);
                const episodeLabel =
                  item.type === 'tv' && item.season && item.episode
                    ? `S${item.season} E${item.episode}`
                    : item.type === 'tv'
                      ? 'TV Show'
                      : 'Movie';

                return (
                  <div
                    key={`${item.type}-${item.id}`}
                    className="group relative flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08] transition-colors p-2 pr-2.5 min-w-[245px] sm:min-w-[270px] max-w-[320px] shrink-0"
                  >
                    <Link
                      href={`/detail/${item.type}/${item.id}`}
                      className="flex items-center gap-3 flex-1 min-w-0"
                    >
                      <div className="relative w-10 h-14 rounded-lg overflow-hidden bg-zinc-800 shrink-0 ring-1 ring-white/10">
                        {poster ? (
                          <Image
                            src={poster}
                            alt={item.title}
                            fill
                            sizes="40px"
                            className="object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white/40">
                            {item.type === 'movie' ? (
                              <Film className="w-4 h-4" />
                            ) : (
                              <Tv className="w-4 h-4" />
                            )}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-semibold text-white truncate">
                          {item.title}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-white/[0.08] text-white/75">
                            {item.type === 'movie' ? (
                              <Film className="w-3 h-3 text-[#60A5FA]" />
                            ) : (
                              <Tv className="w-3 h-3 text-emerald-400" />
                            )}
                            {episodeLabel}
                          </span>
                        </div>
                      </div>
                    </Link>

                    <div className="flex items-center gap-1 shrink-0">
                      <Link
                        href={resumeHref}
                        onClick={() => handleResumeClick(item)}
                        aria-label={`Resume ${item.title}`}
                        title={`Resume ${item.title}`}
                        className="h-8 w-8 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] text-white flex items-center justify-center shadow-md transition-transform active:scale-95"
                      >
                        <Play className="w-3.5 h-3.5 translate-x-[0.5px]" fill="white" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleMarkDone(item)}
                        aria-label={`Mark ${item.title} as watched`}
                        title="Mark as Watched"
                        className="h-7 w-7 rounded-full bg-white/[0.06] hover:bg-emerald-600/80 text-white/65 hover:text-white flex items-center justify-center transition-colors"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDismiss(item)}
                        aria-label={`Remove ${item.title} from currently watching`}
                        title="Hide from Watching Now"
                        className="h-7 w-7 rounded-full bg-white/[0.06] hover:bg-red-500/80 text-white/55 hover:text-white flex items-center justify-center transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ── Collapsed Compact Floating Dot (appears on scroll / other pages) ── */}
      <button
        ref={dotRef}
        type="button"
        onClick={() => setIsDotExpanded(true)}
        aria-label={`Currently watching: ${primaryItem.title}${
          activeItems.length > 1 ? ` and ${activeItems.length - 1} more` : ''
        }. Tap to view.`}
        aria-expanded={isDotExpanded}
        title={`Watching: ${primaryItem.title}`}
        style={{ opacity: 0, pointerEvents: 'none' }}
        className={`fixed top-[74px] right-4 sm:right-6 z-30 group h-11 w-11 rounded-full p-[3px] border backdrop-blur-xl shadow-[0_10px_30px_rgba(0,0,0,0.65)] transition-colors flex items-center justify-center ${
          isMovieThemed
            ? 'bg-[color-mix(in_srgb,var(--card)_92%,transparent)] border-border hover:border-primary/70 movie-theme-transition'
            : 'bg-[#141418]/92 border-white/20 hover:border-white/35'
        }`}
      >
        <div className="relative h-full w-full rounded-full overflow-hidden bg-zinc-800 flex items-center justify-center">
          {primaryPoster ? (
            <Image
              src={primaryPoster}
              alt={primaryItem.title}
              fill
              sizes="40px"
              className="object-cover group-hover:scale-110 transition-transform duration-200"
            />
          ) : (
            <Play
              className={`w-4 h-4 ${isMovieThemed ? 'movie-themed-link' : 'text-[#0A84FF]'}`}
              fill="currentColor"
            />
          )}
          <div className="absolute inset-0 bg-black/25 group-hover:bg-black/15 transition-colors flex items-center justify-center">
            <Play className="w-3 h-3 text-white drop-shadow" fill="white" />
          </div>
        </div>

        {/* Live pulsing dot on the bottom-left edge */}
        <span className="absolute -bottom-0.5 -left-0.5 flex h-3 w-3">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
          <span
            className={`relative inline-flex rounded-full h-3 w-3 bg-emerald-400 ring-2 ${
              isMovieThemed ? 'ring-background' : 'ring-[#0d0d0d]'
            }`}
          />
        </span>

        {/* Count pill if watching multiple titles */}
        {activeItems.length > 1 && (
          <span
            className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center ring-2 ${
              isMovieThemed
                ? 'movie-accent-btn ring-background'
                : 'bg-[#0A84FF] text-white ring-[#0d0d0d]'
            }`}
          >
            {activeItems.length}
          </span>
        )}
      </button>

      {/* ── Expanded Floating Card when Dot is Tapped ──────────────────────── */}
      {isDotExpanded && (
        <>
          <div
            onClick={() => setIsDotExpanded(false)}
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]"
            aria-hidden="true"
          />

          <div
            ref={panelRef}
            role="dialog"
            aria-label="Currently watching"
            className={`fixed top-[74px] right-4 sm:right-6 z-[45] w-[min(calc(100vw-2rem),360px)] origin-top-right rounded-2xl border backdrop-blur-2xl shadow-[0_24px_60px_rgba(0,0,0,0.8)] overflow-hidden ${
              isMovieThemed
                ? 'border-border bg-[color-mix(in_srgb,var(--popover)_96%,transparent)] text-foreground'
                : 'border-white/15 bg-[#141418]/96'
            }`}
          >
            {/* Header */}
            <div
              className={`flex items-center justify-between px-4 py-3 border-b ${
                isMovieThemed ? 'border-border' : 'border-white/10'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
                </span>
                <h2
                  className={`text-xs font-semibold uppercase tracking-wider ${
                    isMovieThemed ? 'text-foreground' : 'text-white/90'
                  }`}
                >
                  Watching Now ({activeItems.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsDotExpanded(false)}
                aria-label="Minimize to dot"
                title="Minimize"
                className={`h-7 w-7 rounded-full flex items-center justify-center transition-colors ${
                  isMovieThemed
                    ? 'bg-secondary/75 hover:bg-secondary text-foreground/80 hover:text-foreground'
                    : 'bg-white/[0.08] hover:bg-white/15 text-white/75 hover:text-white'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Items list */}
            <div
              className={`max-h-[60vh] overflow-y-auto divide-y p-2 space-y-1 ${
                isMovieThemed ? 'divide-border/45' : 'divide-white/[0.06]'
              }`}
            >
              {activeItems.map((item) => {
                const poster = getTMDBImageUrl(item.poster_path, 'w185');
                const resumeHref = buildResumeHref(item);
                const subtitle =
                  item.type === 'tv' && item.season && item.episode
                    ? `TV Show • S${item.season} E${item.episode}`
                    : item.type === 'tv'
                      ? 'TV Show'
                      : 'Movie';

                return (
                  <div
                    key={`${item.type}-${item.id}`}
                    className={`flex items-center gap-3 p-2 rounded-xl transition-colors ${
                      isMovieThemed ? 'hover:bg-secondary/60' : 'hover:bg-white/[0.05]'
                    }`}
                  >
                    <Link
                      href={`/detail/${item.type}/${item.id}`}
                      onClick={() => setIsDotExpanded(false)}
                      className="flex items-center gap-3 flex-1 min-w-0"
                    >
                      <div className="relative w-10 h-14 rounded-lg overflow-hidden bg-zinc-800 shrink-0 ring-1 ring-white/10">
                        {poster ? (
                          <Image
                            src={poster}
                            alt={item.title}
                            fill
                            sizes="40px"
                            className="object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white/40">
                            {item.type === 'movie' ? (
                              <Film className="w-4 h-4" />
                            ) : (
                              <Tv className="w-4 h-4" />
                            )}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-semibold truncate ${
                            isMovieThemed ? 'text-foreground' : 'text-white'
                          }`}
                        >
                          {item.title}
                        </p>
                        <p
                          className={`text-xs mt-0.5 truncate ${
                            isMovieThemed ? 'text-muted-foreground' : 'text-white/55'
                          }`}
                        >
                          {subtitle}
                        </p>
                      </div>
                    </Link>

                    <div className="flex items-center gap-1 shrink-0">
                      <Link
                        href={resumeHref}
                        onClick={() => handleResumeClick(item)}
                        aria-label={`Resume ${item.title}`}
                        title="Resume Watching"
                        className={`h-8 px-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 shadow-md transition-transform active:scale-95 ${
                          isMovieThemed
                            ? 'movie-accent-btn'
                            : 'bg-[#0A84FF] hover:bg-[#0071E3] text-white'
                        }`}
                      >
                        <Play
                          className={isMovieThemed ? 'w-3 h-3 fill-current' : 'w-3 h-3'}
                          fill={isMovieThemed ? 'currentColor' : 'white'}
                        />
                        Resume
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleMarkDone(item)}
                        aria-label={`Mark ${item.title} as watched`}
                        title="Mark as Watched"
                        className={`h-8 w-8 rounded-full hover:bg-emerald-600/80 hover:text-white flex items-center justify-center transition-colors ${
                          isMovieThemed
                            ? 'bg-secondary/75 text-muted-foreground'
                            : 'bg-white/[0.06] text-white/65'
                        }`}
                      >
                        <CheckCircle className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDismiss(item)}
                        aria-label={`Remove ${item.title} from currently watching`}
                        title="Hide"
                        className={`h-8 w-8 rounded-full hover:bg-red-500/80 hover:text-white flex items-center justify-center transition-colors ${
                          isMovieThemed
                            ? 'bg-secondary/75 text-muted-foreground'
                            : 'bg-white/[0.06] text-white/55'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div
              className={`px-3 py-2.5 border-t flex items-center justify-between ${
                isMovieThemed
                  ? 'border-border bg-secondary/35'
                  : 'border-white/10 bg-white/[0.02]'
              }`}
            >
              <span
                className={`text-[11px] ${
                  isMovieThemed ? 'text-muted-foreground' : 'text-white/45'
                }`}
              >
                Tap a title for details or Resume
              </span>
              <Link
                href="/history"
                onClick={() => setIsDotExpanded(false)}
                className={`inline-flex items-center gap-1 text-xs font-medium transition-colors ${
                  isMovieThemed
                    ? 'movie-themed-link'
                    : 'text-[#60A5FA] hover:text-white'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                History
              </Link>
            </div>
          </div>
        </>
      )}
    </>
  );
}
