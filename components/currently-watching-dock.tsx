'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import Link from 'next/link';
import Image from 'next/image';
import gsap from 'gsap';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import {
  useAppStore,
  type DockMode,
  type UpcomingPlanItem,
  type UpcomingVenueFilter,
  type WatchlistItem,
} from '@/lib/store';
import type {
  AutoUpcomingResult,
  UpcomingSource,
} from '@/app/api/tmdb/upcoming-check/route';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import { getWatchPosition } from '@/lib/cookies';
import {
  downloadReleaseCalendarReminder,
  getReleaseCountdown,
  sortUpcomingPlans,
} from '@/lib/upcoming-utils';
import {
  Play,
  CheckCircle,
  X,
  Film,
  Tv,
  ChevronLeft,
  ChevronRight,
  History,
  Bookmark,
  Popcorn,
  Calendar,
  CalendarClock,
  Loader2,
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

interface MergedUpcomingEntry {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  kind: 'episode' | 'movie' | 'series';
  venue: 'cinema' | 'ott';
  platform?: string;
  releaseDate?: string | null;
  note?: string;
  season?: number;
  episode?: number;
  episodeName?: string;
  source?: UpcomingSource | 'manual';
  isManual: boolean;
  dismissKey: string;
  addedAt: number;
}

interface CurrentlyWatchingDockProps {
  /**
   * When true (Home page), displays the full top strip
   * and collapses into the compact floating dot once the user scrolls down.
   * When false (other pages), renders only the compact floating dot.
   */
  showTopBar?: boolean;
}

const SCROLL_COLLAPSE_THRESHOLD = 96;
const DOCK_MODES: readonly DockMode[] = ['watching', 'watchlist', 'upcoming'];
const CLIENT_UPCOMING_CACHE_TTL_MS = 15 * 60 * 1000;
const SESSION_CACHE_KEY = 'freeplix_auto_upcoming_cache_v1';

// Module-level cache shared between top-bar & floating-dot instances across route transitions
let memoryUpcomingCache: {
  signature: string;
  fetchedAt: number;
  items: AutoUpcomingResult[];
} | null = null;

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function readClientUpcomingCache(signature: string): AutoUpcomingResult[] | null {
  const now = Date.now();
  if (
    memoryUpcomingCache &&
    memoryUpcomingCache.signature === signature &&
    now - memoryUpcomingCache.fetchedAt < CLIENT_UPCOMING_CACHE_TTL_MS
  ) {
    return memoryUpcomingCache.items;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      parsed.signature === signature &&
      Array.isArray(parsed.items) &&
      typeof parsed.fetchedAt === 'number' &&
      now - parsed.fetchedAt < CLIENT_UPCOMING_CACHE_TTL_MS
    ) {
      memoryUpcomingCache = parsed;
      return parsed.items as AutoUpcomingResult[];
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeClientUpcomingCache(signature: string, items: AutoUpcomingResult[]): void {
  const payload = { signature, fetchedAt: Date.now(), items };
  memoryUpcomingCache = payload;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore quota errors
  }
}

const SOURCE_LABELS: Record<UpcomingSource | 'manual', string> = {
  watching: 'Watching',
  watchlist: 'Watchlist',
  history: 'History',
  favorites: 'Favorites',
  manual: 'Planned',
};

const MODE_META: Record<
  DockMode,
  {
    label: string;
    shortLabel: string;
    dotBg: string;
    pingBg: string;
    badgeClasses: string;
    pillActive: string;
    footerLinkHref: string;
    footerLinkLabel: string;
    emptyTitle: string;
    emptySubtitle: string;
  }
> = {
  watching: {
    label: 'Watching Now',
    shortLabel: 'Watching',
    dotBg: 'bg-emerald-400',
    pingBg: 'bg-emerald-400',
    badgeClasses: 'bg-[#0A84FF]/20 text-[#60A5FA] border-[#0A84FF]/30',
    pillActive: 'bg-emerald-400',
    footerLinkHref: '/history',
    footerLinkLabel: 'History',
    emptyTitle: 'Nothing watching right now',
    emptySubtitle: 'Start playing a movie or show to resume here',
  },
  watchlist: {
    label: 'Watchlist',
    shortLabel: 'Watchlist',
    dotBg: 'bg-purple-400',
    pingBg: 'bg-purple-400',
    badgeClasses: 'bg-purple-500/20 text-purple-300 border-purple-400/30',
    pillActive: 'bg-purple-400',
    footerLinkHref: '/watchlist',
    footerLinkLabel: 'Watchlist',
    emptyTitle: 'Your watchlist is empty',
    emptySubtitle: 'Bookmark titles to queue them up here',
  },
  upcoming: {
    label: 'Upcoming',
    shortLabel: 'Upcoming',
    dotBg: 'bg-amber-400',
    pingBg: 'bg-amber-400',
    badgeClasses: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
    pillActive: 'bg-amber-400',
    footerLinkHref: '/?tab=new',
    footerLinkLabel: 'New Releases',
    emptyTitle: 'No upcoming releases found',
    emptySubtitle: 'Next episodes & future releases from your lists appear here automatically',
  },
};

function buildResumeHref(item: {
  id: number;
  type: 'movie' | 'tv';
  season?: number;
  episode?: number;
}): string {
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
    watchlist,
    favorites,
    upcomingPlans,
    addToCurrentlyWatching,
    removeFromCurrentlyWatching,
    addToAlreadyWatched,
    removeFromWatchlist,
    removeUpcomingPlan,
  } = useBackendActions();

  const dockMode = useAppStore((s) => s.dockMode);
  const setDockMode = useAppStore((s) => s.setDockMode);
  const upcomingVenueFilter = useAppStore((s) => s.upcomingVenueFilter);
  const setUpcomingVenueFilter = useAppStore((s) => s.setUpcomingVenueFilter);
  const hasSwipedDockHeader = useAppStore((s) => s.hasSwipedDockHeader);
  const setHasSwipedDockHeader = useAppStore((s) => s.setHasSwipedDockHeader);
  const dismissedUpcomingKeys = useAppStore((s) => s.dismissedUpcomingKeys);
  const dismissUpcomingKey = useAppStore((s) => s.dismissUpcomingKey);

  const [hydrated, setHydrated] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isDotExpanded, setIsDotExpanded] = useState(false);
  const [isPanelMounted, setIsPanelMounted] = useState(false);
  const [autoUpcoming, setAutoUpcoming] = useState<AutoUpcomingResult[]>([]);
  const [upcomingLoading, setUpcomingLoading] = useState(false);

  const dotRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);

  const topHeaderTitleRef = useRef<HTMLDivElement>(null);
  const topListRef = useRef<HTMLDivElement>(null);
  const popupHeaderTitleRef = useRef<HTMLDivElement>(null);
  const popupListRef = useRef<HTMLDivElement>(null);

  const slideDirRef = useRef<1 | -1 | 0>(0);
  const swipeStateRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    lockedAxis: 'x' | 'y' | null;
    lastDx: number;
    strictLock: boolean;
    target: 'top' | 'popup';
  } | null>(null);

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

  const openPanel = useCallback(() => {
    setIsPanelMounted(true);
    setIsDotExpanded(true);
  }, []);

  const closePanel = useCallback(() => {
    setIsDotExpanded(false);
  }, []);

  const switchMode = useCallback(
    (nextMode: DockMode, direction: 1 | -1) => {
      if (nextMode === dockMode) return;
      slideDirRef.current = direction;
      setDockMode(nextMode);
    },
    [dockMode, setDockMode]
  );

  const stepMode = useCallback(
    (delta: 1 | -1) => {
      const idx = DOCK_MODES.indexOf(dockMode);
      const nextIdx = (idx + delta + DOCK_MODES.length) % DOCK_MODES.length;
      switchMode(DOCK_MODES[nextIdx], delta);
    },
    [dockMode, switchMode]
  );

  const jumpToMode = useCallback(
    (targetMode: DockMode) => {
      if (targetMode === dockMode) return;
      const curIdx = DOCK_MODES.indexOf(dockMode);
      const targetIdx = DOCK_MODES.indexOf(targetMode);
      const direction: 1 | -1 = targetIdx > curIdx ? 1 : -1;
      switchMode(targetMode, direction);
    },
    [dockMode, switchMode]
  );

  // Close expanded dot panel on Escape & allow ArrowLeft / ArrowRight mode switching
  useEffect(() => {
    if (!isDotExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closePanel();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepMode(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepMode(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDotExpanded, closePanel, stepMode]);

  // ── Candidate Collection for Auto-Upcoming Detection ────────────────────

  const upcomingCandidates = useMemo(() => {
    if (!hydrated) return [];
    const seen = new Set<string>();
    const list: Array<{ id: number; type: 'movie' | 'tv'; source: UpcomingSource }> = [];

    const push = (id: number, type: 'movie' | 'tv', source: UpcomingSource) => {
      if (list.length >= 38) return;
      const key = `${type}-${String(id)}`;
      if (seen.has(key)) return;
      seen.add(key);
      list.push({ id, type, source });
    };

    // Priority 1: Currently watching (especially TV shows with next airing episodes!)
    for (const item of currentlyWatching) {
      push(item.id, item.type, 'watching');
    }
    // Priority 2: Watchlist (upcoming movies & series bookmarked to watch)
    for (const item of watchlist) {
      push(item.id, item.type, 'watchlist');
    }
    // Priority 3: Recent watch history (e.g. TV shows watched up to latest aired episode)
    for (const item of watchHistory.slice(0, 18)) {
      push(item.id, item.type, 'history');
    }
    // Priority 4: Favorites (ongoing favorite shows or favorited upcoming films)
    for (const item of favorites.slice(0, 15)) {
      push(item.id, item.type, 'favorites');
    }

    return list;
  }, [hydrated, currentlyWatching, watchlist, watchHistory, favorites]);

  const candidatesSignature = useMemo(() => {
    if (upcomingCandidates.length === 0) return '';
    const today = getLocalTodayIso();
    const idsPart = upcomingCandidates.map((c) => `${c.type}:${c.id}:${c.source}`).join(',');
    return `${today}|${idsPart}`;
  }, [upcomingCandidates]);

  // Auto-check TMDB for future releases & next airing episodes based on user's lists
  useEffect(() => {
    if (!hydrated) return;
    if (!candidatesSignature || upcomingCandidates.length === 0) {
      setAutoUpcoming([]);
      setUpcomingLoading(false);
      return;
    }

    const cached = readClientUpcomingCache(candidatesSignature);
    if (cached) {
      setAutoUpcoming(cached);
      setUpcomingLoading(false);
      return;
    }

    const controller = new AbortController();
    setUpcomingLoading(true);

    const runCheck = async () => {
      try {
        const res = await fetch('/api/tmdb/upcoming-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: upcomingCandidates,
            today: getLocalTodayIso(),
          }),
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        const found: AutoUpcomingResult[] = Array.isArray(data?.upcoming) ? data.upcoming : [];
        writeClientUpcomingCache(candidatesSignature, found);
        if (!controller.signal.aborted) {
          setAutoUpcoming(found);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          console.error('[freeplix] upcoming-check error:', err);
        }
      } finally {
        if (!controller.signal.aborted) {
          setUpcomingLoading(false);
        }
      }
    };

    runCheck();
    return () => controller.abort();
  }, [hydrated, candidatesSignature, upcomingCandidates]);

  // ── Data Preparation ────────────────────────────────────────────────────

  const activeWatchingItems = useMemo<ActiveWatchingEntry[]>(() => {
    if (!hydrated) return [];

    const watchedSet = new Set(alreadyWatched.map((w) => `${w.type}-${String(w.id)}`));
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

  const watchlistItems = useMemo<WatchlistItem[]>(() => {
    if (!hydrated) return [];
    return watchlist.slice(0, 10);
  }, [hydrated, watchlist]);

  // Merge manual Cinema/OTT plans + auto-detected upcoming movies & next airing episodes
  const allUpcomingSorted = useMemo<MergedUpcomingEntry[]>(() => {
    if (!hydrated) return [];

    const dismissedSet = new Set(dismissedUpcomingKeys);
    const watchedMovieIds = new Set(
      alreadyWatched.filter((w) => w.type === 'movie').map((w) => String(w.id))
    );
    const autoMap = new Map<string, AutoUpcomingResult>();
    for (const autoItem of autoUpcoming) {
      autoMap.set(`${autoItem.type}-${String(autoItem.id)}`, autoItem);
    }

    const merged: MergedUpcomingEntry[] = [];
    const seen = new Set<string>();

    // 1. Include user's explicit manual plans first (enriching with auto episode info if available)
    for (const plan of upcomingPlans) {
      const key = `${plan.type}-${String(plan.id)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const autoMatch = autoMap.get(key);
      const kind: MergedUpcomingEntry['kind'] =
        autoMatch?.kind ?? (plan.type === 'tv' ? 'series' : 'movie');

      merged.push({
        id: plan.id,
        type: plan.type,
        title: plan.title,
        poster_path: plan.poster_path,
        kind,
        venue: plan.venue,
        platform: plan.platform || autoMatch?.platform,
        releaseDate: plan.releaseDate ?? autoMatch?.releaseDate ?? null,
        note: plan.note,
        season: autoMatch?.season,
        episode: autoMatch?.episode,
        episodeName: autoMatch?.episodeName,
        source: 'manual',
        isManual: true,
        dismissKey: `${key}:${plan.releaseDate || 'manual'}`,
        addedAt: plan.addedAt,
      });
    }

    // 2. Include auto-detected upcoming items from Watching / Watchlist / History / Favorites
    for (const autoItem of autoUpcoming) {
      const key = `${autoItem.type}-${String(autoItem.id)}`;
      if (seen.has(key)) continue;
      if (autoItem.type === 'movie' && watchedMovieIds.has(String(autoItem.id))) continue;

      // Versioned dismiss key so dismissing Episode 4 won't hide Episode 5 next week
      const dismissKey = `${key}:${autoItem.releaseDate || 'tba'}:${autoItem.season ?? 0}-${autoItem.episode ?? 0}`;
      if (dismissedSet.has(dismissKey) || dismissedSet.has(key)) continue;

      seen.add(key);
      merged.push({
        id: autoItem.id,
        type: autoItem.type,
        title: autoItem.title,
        poster_path: autoItem.poster_path,
        kind: autoItem.kind,
        venue: autoItem.venue,
        platform: autoItem.platform,
        releaseDate: autoItem.releaseDate,
        season: autoItem.season,
        episode: autoItem.episode,
        episodeName: autoItem.episodeName,
        source: autoItem.source,
        isManual: false,
        dismissKey,
        addedAt: 0,
      });
    }

    return sortUpcomingPlans(merged);
  }, [hydrated, upcomingPlans, autoUpcoming, dismissedUpcomingKeys, alreadyWatched]);

  const filteredUpcomingItems = useMemo<MergedUpcomingEntry[]>(() => {
    if (upcomingVenueFilter === 'all') return allUpcomingSorted;
    if (upcomingVenueFilter === 'episodes') {
      return allUpcomingSorted.filter((u) => u.kind === 'episode');
    }
    if (upcomingVenueFilter === 'cinema') {
      return allUpcomingSorted.filter((u) => u.venue === 'cinema');
    }
    return allUpcomingSorted.filter((u) => u.venue === 'ott' && u.kind !== 'episode');
  }, [allUpcomingSorted, upcomingVenueFilter]);

  const hasReleaseWeekUpcoming = useMemo(
    () =>
      allUpcomingSorted.some(
        (item) => getReleaseCountdown(item.releaseDate, item.venue).isReleaseWeek
      ),
    [allUpcomingSorted]
  );

  const hasAnyItems =
    activeWatchingItems.length > 0 || watchlistItems.length > 0 || allUpcomingSorted.length > 0;

  const modeCounts: Record<DockMode, number> = {
    watching: activeWatchingItems.length,
    watchlist: watchlistItems.length,
    upcoming: allUpcomingSorted.length,
  };

  const activeModeCount = modeCounts[dockMode];
  const currentMeta = MODE_META[dockMode];

  // Primary preview item for the compact floating dot
  const primaryDotPreview = useMemo<{
    title: string;
    poster_path: string | null;
    count: number;
  } | null>(() => {
    if (!hasAnyItems) return null;

    if (dockMode === 'watching' && activeWatchingItems[0]) {
      return {
        title: activeWatchingItems[0].title,
        poster_path: activeWatchingItems[0].poster_path,
        count: activeWatchingItems.length,
      };
    }
    if (dockMode === 'watchlist' && watchlistItems[0]) {
      return {
        title: watchlistItems[0].title,
        poster_path: watchlistItems[0].poster_path,
        count: watchlistItems.length,
      };
    }
    if (dockMode === 'upcoming' && allUpcomingSorted[0]) {
      return {
        title: allUpcomingSorted[0].title,
        poster_path: allUpcomingSorted[0].poster_path,
        count: allUpcomingSorted.length,
      };
    }

    const fallback = activeWatchingItems[0] || allUpcomingSorted[0] || watchlistItems[0];
    if (!fallback) return null;
    return {
      title: fallback.title,
      poster_path: fallback.poster_path,
      count: activeModeCount,
    };
  }, [hasAnyItems, dockMode, activeWatchingItems, watchlistItems, allUpcomingSorted, activeModeCount]);

  const showFloatingDot = hasAnyItems && (isScrolled || !showTopBar);

  // ── GSAP Animations ─────────────────────────────────────────────────────

  // Smooth floating dot entrance/exit
  useEffect(() => {
    const el = dotRef.current;
    if (!el) return;
    const visible = showFloatingDot && !isDotExpanded;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.style.opacity = visible ? '1' : '0';
      el.style.pointerEvents = visible ? 'auto' : 'none';
      el.style.transform = 'none';
      return;
    }

    gsap.to(el, {
      opacity: visible ? 1 : 0,
      scale: visible ? 1 : 0.72,
      y: visible ? 0 : -4,
      duration: visible ? 0.28 : 0.14,
      delay: visible ? 0.08 : 0,
      ease: visible ? 'back.out(1.6)' : 'power2.in',
      force3D: true,
      overwrite: 'auto',
      pointerEvents: visible ? 'auto' : 'none',
    });
  }, [showFloatingDot, isDotExpanded]);

  // Butter-smooth morph opening & closing animation (useLayoutEffect avoids 1-frame flash!)
  useLayoutEffect(() => {
    if (!isPanelMounted) return;
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    if (!panel || !backdrop) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      if (isDotExpanded) {
        gsap.set(backdrop, { opacity: 1 });
        gsap.set(panel, { opacity: 1, scale: 1, clipPath: 'none' });
      } else {
        setIsPanelMounted(false);
      }
      return;
    }

    const collapsedClip = 'inset(0px 0px calc(100% - 44px) calc(100% - 44px) round 9999px)';
    const expandedClip = 'inset(0px 0px 0px 0px round 16px)';

    gsap.killTweensOf([panel, backdrop]);
    const rows = panel.querySelectorAll<HTMLElement>('[data-dock-row]');
    if (rows.length > 0) gsap.killTweensOf(rows);

    if (isDotExpanded) {
      const tl = gsap.timeline({
        defaults: { force3D: true },
        onComplete: () => {
          gsap.set(panel, { clearProps: 'clipPath,willChange' });
        },
      });

      gsap.set(panel, { willChange: 'transform, opacity, clip-path' });

      tl.fromTo(
        backdrop,
        { opacity: 0 },
        { opacity: 1, duration: 0.22, ease: 'power2.out' },
        0
      ).fromTo(
        panel,
        {
          opacity: 0.35,
          scale: 0.9,
          clipPath: collapsedClip,
        },
        {
          opacity: 1,
          scale: 1,
          clipPath: expandedClip,
          duration: 0.34,
          ease: 'expo.out',
        },
        0.02
      );

      if (rows.length > 0) {
        tl.fromTo(
          rows,
          { opacity: 0, y: 8 },
          {
            opacity: 1,
            y: 0,
            duration: 0.22,
            stagger: 0.025,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
          },
          0.08
        );
      }

      return () => {
        tl.kill();
      };
    }

    // Smooth reverse morph into dot before unmounting
    const exitTl = gsap.timeline({
      defaults: { force3D: true },
      onComplete: () => {
        setIsPanelMounted(false);
      },
    });

    gsap.set(panel, { willChange: 'transform, opacity, clip-path' });

    if (rows.length > 0) {
      exitTl.to(
        rows,
        { opacity: 0, y: -4, duration: 0.1, ease: 'power2.in' },
        0
      );
    }

    exitTl
      .to(
        panel,
        {
          opacity: 0,
          scale: 0.9,
          clipPath: collapsedClip,
          duration: 0.22,
          ease: 'power3.in',
        },
        0.02
      )
      .to(
        backdrop,
        { opacity: 0, duration: 0.18, ease: 'power2.in' },
        0.04
      );

    return () => {
      exitTl.kill();
    };
  }, [isDotExpanded, isPanelMounted]);

  // Directional horizontal slide transition when dockMode changes
  useLayoutEffect(() => {
    const dir = slideDirRef.current;
    if (dir === 0) return;
    slideDirRef.current = 0;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const titleEls = [topHeaderTitleRef.current, popupHeaderTitleRef.current].filter(
      Boolean
    ) as HTMLDivElement[];
    const listEls = [topListRef.current, popupListRef.current].filter(
      Boolean
    ) as HTMLDivElement[];

    if (titleEls.length > 0) {
      gsap.fromTo(
        titleEls,
        { x: dir * 22, opacity: 0 },
        {
          x: 0,
          opacity: 1,
          duration: 0.24,
          ease: 'power3.out',
          force3D: true,
          clearProps: 'transform,opacity',
        }
      );
    }

    if (listEls.length > 0) {
      gsap.fromTo(
        listEls,
        { x: dir * 18, opacity: 0 },
        {
          x: 0,
          opacity: 1,
          duration: 0.24,
          ease: 'power3.out',
          force3D: true,
          clearProps: 'transform,opacity',
        }
      );
    }
  }, [dockMode]);

  // ── Touch Swipe Gesture Handlers ────────────────────────────────────────

  const makeSwipeHandlers = useCallback(
    (target: 'top' | 'popup', strictLock = false) => ({
      onTouchStart: (e: ReactTouchEvent) => {
        if (e.touches.length !== 1) return;
        const touch = e.touches[0];
        swipeStateRef.current = {
          startX: touch.clientX,
          startY: touch.clientY,
          startTime: performance.now(),
          lockedAxis: null,
          lastDx: 0,
          strictLock,
          target,
        };
      },
      onTouchMove: (e: ReactTouchEvent) => {
        const st = swipeStateRef.current;
        if (!st || e.touches.length !== 1) return;
        const touch = e.touches[0];
        const dx = touch.clientX - st.startX;
        const dy = touch.clientY - st.startY;
        st.lastDx = dx;

        if (!st.lockedAxis) {
          if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
          const ratio = st.strictLock ? 1.55 : 1.15;
          if (Math.abs(dx) > Math.abs(dy) * ratio) {
            st.lockedAxis = 'x';
          } else {
            st.lockedAxis = 'y';
            return;
          }
        }

        if (st.lockedAxis !== 'x') return;

        const titleEl =
          st.target === 'top' ? topHeaderTitleRef.current : popupHeaderTitleRef.current;
        if (titleEl) {
          const damped = Math.max(-36, Math.min(36, dx * 0.35));
          titleEl.style.transform = `translate3d(${damped}px, 0, 0)`;
        }
      },
      onTouchEnd: () => {
        const st = swipeStateRef.current;
        swipeStateRef.current = null;
        if (!st) return;

        const titleEl =
          st.target === 'top' ? topHeaderTitleRef.current : popupHeaderTitleRef.current;

        if (st.lockedAxis !== 'x') return;

        const dt = Math.max(performance.now() - st.startTime, 1);
        const absDx = Math.abs(st.lastDx);
        const velocity = absDx / dt; // px/ms
        const minDist = st.strictLock ? 46 : 34;

        if (absDx >= minDist || (velocity > 0.32 && absDx >= 18)) {
          if (titleEl) titleEl.style.transform = '';
          if (!hasSwipedDockHeader) {
            setHasSwipedDockHeader(true);
          }
          stepMode(st.lastDx < 0 ? 1 : -1);
        } else if (titleEl) {
          gsap.to(titleEl, {
            x: 0,
            duration: 0.22,
            ease: 'power3.out',
            clearProps: 'transform',
          });
        }
      },
      onTouchCancel: () => {
        const st = swipeStateRef.current;
        swipeStateRef.current = null;
        if (!st) return;
        const titleEl =
          st.target === 'top' ? topHeaderTitleRef.current : popupHeaderTitleRef.current;
        if (titleEl) {
          gsap.to(titleEl, {
            x: 0,
            duration: 0.2,
            ease: 'power3.out',
            clearProps: 'transform',
          });
        }
      },
    }),
    [hasSwipedDockHeader, setHasSwipedDockHeader, stepMode]
  );

  const topHeaderSwipe = useMemo(() => makeSwipeHandlers('top', false), [makeSwipeHandlers]);
  const popupHeaderSwipe = useMemo(() => makeSwipeHandlers('popup', false), [makeSwipeHandlers]);
  const popupBodySwipe = useMemo(() => makeSwipeHandlers('popup', true), [makeSwipeHandlers]);

  if (!hydrated || !hasAnyItems || !primaryDotPreview) {
    return null;
  }

  const primaryPoster = getTMDBImageUrl(primaryDotPreview.poster_path, 'w185');

  // ── Item Action Handlers ────────────────────────────────────────────────

  const handleMarkDone = (item: {
    id: number;
    type: 'movie' | 'tv';
    title: string;
    poster_path: string | null;
  }) => {
    addToAlreadyWatched({
      id: item.id,
      type: item.type,
      title: item.title,
      poster_path: item.poster_path,
      addedAt: Date.now(),
    });
  };

  const handleDismissWatching = (item: ActiveWatchingEntry) => {
    removeFromCurrentlyWatching(item.id, item.type);
  };

  const handleRemoveOrDismissUpcoming = (item: MergedUpcomingEntry) => {
    if (item.isManual) {
      removeUpcomingPlan(item.id, item.type);
    }
    dismissUpcomingKey(item.dismissKey);
  };

  const handleResumeOrStart = (item: {
    id: number;
    type: 'movie' | 'tv';
    title: string;
    poster_path: string | null;
    season?: number;
    episode?: number;
  }) => {
    addToCurrentlyWatching({
      id: item.id,
      type: item.type,
      title: item.title,
      poster_path: item.poster_path,
      startedAt: Date.now(),
      season: item.season,
      episode: item.episode,
    });
    closePanel();
  };

  // ── Shared Mode Header Controls ─────────────────────────────────────────

  const renderModeSwitcherHeader = (variant: 'top' | 'popup') => {
    const titleRef = variant === 'top' ? topHeaderTitleRef : popupHeaderTitleRef;
    const swipeProps = variant === 'top' ? topHeaderSwipe : popupHeaderSwipe;
    const useThemedPopupText = variant === 'popup' && isMovieThemed;

    return (
      <div
        {...swipeProps}
        style={{ touchAction: 'pan-y' }}
        className="flex items-center gap-2 min-w-0 select-none cursor-grab active:cursor-grabbing"
      >
        {/* Active Mode Label + Pulsing Dot + Count */}
        <div
          ref={titleRef}
          className="flex items-center gap-2 min-w-0 will-change-transform"
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 transition-colors ${currentMeta.pingBg}`}
            />
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 transition-colors ${currentMeta.dotBg}`}
            />
          </span>
          <span
            className={`text-xs font-semibold uppercase tracking-wider truncate ${
              useThemedPopupText ? 'text-foreground' : 'text-white/90'
            }`}
          >
            {currentMeta.label}
          </span>
          {activeModeCount > 0 && (
            <span
              className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full border leading-none shrink-0 transition-colors ${currentMeta.badgeClasses}`}
            >
              {activeModeCount}
            </span>
          )}
        </div>

        {/* Tiny Clickable Pagination Dots */}
        <div className="flex items-center gap-1 shrink-0" role="tablist" aria-label="Dock lists">
          {DOCK_MODES.map((mode) => {
            const isActive = mode === dockMode;
            const showUpcomingAlert =
              mode === 'upcoming' && !isActive && hasReleaseWeekUpcoming;
            return (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`${MODE_META[mode].label} (${modeCounts[mode]})`}
                title={`${MODE_META[mode].label} (${modeCounts[mode]})`}
                onClick={() => jumpToMode(mode)}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  isActive
                    ? `w-4 ${MODE_META[mode].pillActive}`
                    : showUpcomingAlert
                      ? 'w-1.5 bg-amber-400/80 animate-pulse'
                      : useThemedPopupText
                        ? 'w-1.5 bg-foreground/25 hover:bg-foreground/55'
                        : 'w-1.5 bg-white/25 hover:bg-white/55'
                }`}
              />
            );
          })}
        </div>

        {/* Desktop Hover Prev / Next Controls */}
        <div className="hidden md:inline-flex items-center gap-1 shrink-0 opacity-0 scale-95 pointer-events-none group-hover/dock:opacity-100 group-hover/dock:scale-100 group-hover/dock:pointer-events-auto focus-within:opacity-100 focus-within:scale-100 focus-within:pointer-events-auto transition-all duration-150">
          <button
            type="button"
            onClick={() => stepMode(-1)}
            aria-label="Previous list"
            title="Previous list"
            className={`h-6 w-6 rounded-full flex items-center justify-center transition-colors ${
              useThemedPopupText
                ? 'bg-secondary/75 hover:bg-secondary text-foreground/80 hover:text-foreground'
                : 'bg-white/[0.08] hover:bg-white/20 text-white/75 hover:text-white'
            }`}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => stepMode(1)}
            aria-label="Next list"
            title="Next list"
            className={`h-6 w-6 rounded-full flex items-center justify-center transition-colors ${
              useThemedPopupText
                ? 'bg-secondary/75 hover:bg-secondary text-foreground/80 hover:text-foreground'
                : 'bg-white/[0.08] hover:bg-white/20 text-white/75 hover:text-white'
            }`}
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  // ── Venue / Kind Filter Chips (Upcoming Mode) ───────────────────────────

  const renderVenueFilterChips = () => {
    if (dockMode !== 'upcoming' || allUpcomingSorted.length === 0) return null;
    const episodesCount = allUpcomingSorted.filter((u) => u.kind === 'episode').length;
    const cinemaCount = allUpcomingSorted.filter((u) => u.venue === 'cinema').length;
    const ottCount = allUpcomingSorted.filter((u) => u.venue === 'ott' && u.kind !== 'episode').length;

    const nonZeroCategories = [episodesCount, cinemaCount, ottCount].filter((c) => c > 0).length;
    if (nonZeroCategories <= 1 && upcomingVenueFilter === 'all') return null;

    const options: Array<{ key: UpcomingVenueFilter; label: string; count: number }> = [
      { key: 'all', label: 'All', count: allUpcomingSorted.length },
      ...(episodesCount > 0 || upcomingVenueFilter === 'episodes'
        ? [{ key: 'episodes' as const, label: 'Episodes', count: episodesCount }]
        : []),
      ...(cinemaCount > 0 || upcomingVenueFilter === 'cinema'
        ? [{ key: 'cinema' as const, label: 'Cinema', count: cinemaCount }]
        : []),
      ...(ottCount > 0 || upcomingVenueFilter === 'ott'
        ? [{ key: 'ott' as const, label: 'OTT', count: ottCount }]
        : []),
    ];

    return (
      <div className="flex items-center gap-1.5 mb-2 flex-wrap">
        {options.map((opt) => {
          const active = upcomingVenueFilter === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => setUpcomingVenueFilter(opt.key)}
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors inline-flex items-center gap-1 ${
                active
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                  : 'bg-white/[0.04] text-white/55 border-white/[0.08] hover:text-white/85 hover:bg-white/[0.08]'
              }`}
            >
              {opt.key === 'cinema' && <Popcorn className="w-3 h-3" />}
              {opt.key === 'episodes' && <CalendarClock className="w-3 h-3" />}
              {opt.key === 'ott' && <Tv className="w-3 h-3" />}
              {opt.label}
              <span className="opacity-70">{opt.count}</span>
            </button>
          );
        })}
      </div>
    );
  };

  // ── Empty / Loading State with Quick Mode Jump Pills ────────────────────

  const renderEmptyState = (compact = false) => {
    if (dockMode === 'upcoming' && upcomingLoading) {
      return (
        <div
          className={`flex items-center gap-2.5 rounded-xl border ${
            compact && isMovieThemed
              ? 'border-border/60 bg-secondary/40 text-muted-foreground'
              : 'border-white/[0.07] bg-white/[0.03] text-white/65'
          } ${compact ? 'px-3 py-3' : 'px-3.5 py-2.5'}`}
        >
          <Loader2 className="w-4 h-4 animate-spin text-amber-400 shrink-0" />
          <span className="text-xs">
            Checking upcoming releases &amp; next episodes from your lists...
          </span>
        </div>
      );
    }

    const nonEmptyModes = DOCK_MODES.filter((m) => m !== dockMode && modeCounts[m] > 0);
    return (
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border ${
          compact && isMovieThemed
            ? 'border-border/60 bg-secondary/40'
            : 'border-white/[0.07] bg-white/[0.03]'
        } ${compact ? 'px-3 py-3' : 'px-3.5 py-2.5'}`}
      >
        <div className="min-w-0">
          <p
            className={`text-xs font-semibold ${
              compact && isMovieThemed ? 'text-foreground' : 'text-white/80'
            }`}
          >
            {currentMeta.emptyTitle}
          </p>
          <p
            className={`text-[11px] mt-0.5 ${
              compact && isMovieThemed ? 'text-muted-foreground' : 'text-white/45'
            }`}
          >
            {currentMeta.emptySubtitle}
          </p>
        </div>
        {nonEmptyModes.length > 0 && (
          <div className="flex items-center gap-1.5 shrink-0">
            {nonEmptyModes.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => jumpToMode(m)}
                className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/[0.07] hover:bg-white/15 text-white/85 border border-white/10 transition-colors inline-flex items-center gap-1.5"
              >
                <span className={`h-1.5 w-1.5 rounded-full ${MODE_META[m].dotBg}`} />
                {MODE_META[m].shortLabel} ({modeCounts[m]})
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  // ── Top Bar Cards Renderer ──────────────────────────────────────────────

  const renderTopBarItems = () => {
    if (dockMode === 'watching') {
      if (activeWatchingItems.length === 0) return renderEmptyState();
      return (
        <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
          {activeWatchingItems.map((item) => {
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
                key={`watching-${item.type}-${item.id}`}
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
                    onClick={() => handleResumeOrStart(item)}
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
                    onClick={() => handleDismissWatching(item)}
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
      );
    }

    if (dockMode === 'watchlist') {
      if (watchlistItems.length === 0) return renderEmptyState();
      return (
        <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
          {watchlistItems.map((item) => {
            const poster = getTMDBImageUrl(item.poster_path, 'w185');
            const playHref = buildResumeHref(item);
            return (
              <div
                key={`watchlist-${item.type}-${item.id}`}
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
                        <Bookmark className="w-4 h-4" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-semibold text-white truncate">
                      {item.title}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-purple-500/15 text-purple-200">
                        {item.type === 'movie' ? (
                          <Film className="w-3 h-3 text-purple-300" />
                        ) : (
                          <Tv className="w-3 h-3 text-purple-300" />
                        )}
                        {item.type === 'movie' ? 'Movie' : 'TV Show'}
                      </span>
                    </div>
                  </div>
                </Link>

                <div className="flex items-center gap-1 shrink-0">
                  <Link
                    href={playHref}
                    onClick={() => handleResumeOrStart(item)}
                    aria-label={`Play ${item.title}`}
                    title={`Play ${item.title}`}
                    className="h-8 w-8 rounded-full bg-purple-600 hover:bg-purple-500 text-white flex items-center justify-center shadow-md transition-transform active:scale-95"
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
                    onClick={() => removeFromWatchlist(item.id, item.type)}
                    aria-label={`Remove ${item.title} from watchlist`}
                    title="Remove from Watchlist"
                    className="h-7 w-7 rounded-full bg-white/[0.06] hover:bg-red-500/80 text-white/55 hover:text-white flex items-center justify-center transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    // Upcoming mode (auto-detected next episodes + future releases + manual plans)
    if (allUpcomingSorted.length === 0) return renderEmptyState();
    if (filteredUpcomingItems.length === 0) {
      return (
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <span className="text-xs text-white/60">
            No {upcomingVenueFilter} items right now.
          </span>
          <button
            type="button"
            onClick={() => setUpcomingVenueFilter('all')}
            className="text-xs font-medium text-amber-300 hover:text-amber-200"
          >
            Show All
          </button>
        </div>
      );
    }

    return (
      <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
        {filteredUpcomingItems.map((item) => {
          const poster = getTMDBImageUrl(item.poster_path, 'w185');
          const countdown = getReleaseCountdown(item.releaseDate, item.venue);
          const isOut = countdown.status === 'released' || countdown.status === 'today';
          const epTag =
            item.kind === 'episode' && item.season && item.episode
              ? `S${item.season} E${item.episode}`
              : null;
          const venueBadge =
            item.venue === 'cinema'
              ? item.platform || 'Cinema'
              : item.platform || 'OTT';
          const subText = [
            countdown.formattedDate,
            item.episodeName || item.note || (item.source ? SOURCE_LABELS[item.source] : ''),
          ]
            .filter(Boolean)
            .join(' • ');

          return (
            <div
              key={`upcoming-${item.type}-${item.id}`}
              className={`group relative flex items-center gap-3 rounded-xl border transition-colors p-2 pr-2.5 min-w-[270px] sm:min-w-[300px] max-w-[355px] shrink-0 ${
                isOut
                  ? 'border-amber-400/35 bg-amber-500/[0.09] hover:bg-amber-500/[0.14]'
                  : 'border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08]'
              }`}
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
                    <div className="w-full h-full flex items-center justify-center text-amber-400/70">
                      {item.venue === 'cinema' ? (
                        <Popcorn className="w-4 h-4" />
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
                  <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                        isOut
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : countdown.isReleaseWeek
                            ? 'bg-amber-500/25 text-amber-200'
                            : 'bg-white/[0.08] text-white/75'
                      }`}
                    >
                      {countdown.badgeLabel}
                    </span>
                    {epTag && (
                      <span className="inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-sky-500/20 text-sky-300">
                        {epTag}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-300 truncate max-w-[105px]">
                      {item.venue === 'cinema' ? (
                        <Popcorn className="w-2.5 h-2.5 shrink-0" />
                      ) : (
                        <Tv className="w-2.5 h-2.5 shrink-0" />
                      )}
                      <span className="truncate">{venueBadge}</span>
                    </span>
                  </div>
                  {subText && (
                    <p className="text-[10px] text-white/45 mt-0.5 truncate">{subText}</p>
                  )}
                </div>
              </Link>

              <div className="flex items-center gap-1 shrink-0">
                {isOut && item.venue === 'ott' && (
                  <Link
                    href={buildResumeHref(item)}
                    onClick={() => handleResumeOrStart(item)}
                    aria-label={`Watch ${item.title}`}
                    title={epTag ? `Watch ${epTag}` : 'Watch Now'}
                    className="h-8 w-8 rounded-full bg-amber-500 hover:bg-amber-400 text-black flex items-center justify-center shadow-md transition-transform active:scale-95"
                  >
                    <Play className="w-3.5 h-3.5 translate-x-[0.5px]" fill="currentColor" />
                  </Link>
                )}
                {!isOut && item.releaseDate && (
                  <button
                    type="button"
                    onClick={() => downloadReleaseCalendarReminder(item)}
                    aria-label={`Add ${item.title} to calendar`}
                    title="Add Release Reminder (.ics)"
                    className="h-7 w-7 rounded-full bg-white/[0.06] hover:bg-amber-500/80 text-amber-300 hover:text-black flex items-center justify-center transition-colors"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                  </button>
                )}
                {isOut && item.kind !== 'episode' && (
                  <button
                    type="button"
                    onClick={() => handleMarkDone(item)}
                    aria-label={`Mark ${item.title} as watched`}
                    title="Mark as Watched"
                    className="h-7 w-7 rounded-full bg-white/[0.06] hover:bg-emerald-600/80 text-white/70 hover:text-white flex items-center justify-center transition-colors"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleRemoveOrDismissUpcoming(item)}
                  aria-label={`Hide ${item.title} from upcoming`}
                  title={item.isManual ? 'Remove plan' : 'Hide from Upcoming'}
                  className="h-7 w-7 rounded-full bg-white/[0.06] hover:bg-red-500/80 text-white/55 hover:text-white flex items-center justify-center transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // ── Popup Rows Renderer ─────────────────────────────────────────────────

  const popupRowHoverClass = isMovieThemed ? 'hover:bg-secondary/60' : 'hover:bg-white/[0.05]';
  const popupTitleClass = isMovieThemed ? 'text-foreground' : 'text-white';
  const popupSubClass = isMovieThemed ? 'text-muted-foreground' : 'text-white/55';
  const popupIconBtnBase = isMovieThemed
    ? 'bg-secondary/75 text-muted-foreground'
    : 'bg-white/[0.06] text-white/65';

  const renderPopupItems = () => {
    if (dockMode === 'watching') {
      if (activeWatchingItems.length === 0) return renderEmptyState(true);
      return activeWatchingItems.map((item) => {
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
            key={`popup-watching-${item.type}-${item.id}`}
            data-dock-row
            className={`flex items-center gap-3 p-2 rounded-xl transition-colors ${popupRowHoverClass}`}
          >
            <Link
              href={`/detail/${item.type}/${item.id}`}
              onClick={closePanel}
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
                <p className={`text-sm font-semibold truncate ${popupTitleClass}`}>{item.title}</p>
                <p className={`text-xs mt-0.5 truncate ${popupSubClass}`}>{subtitle}</p>
              </div>
            </Link>

            <div className="flex items-center gap-1 shrink-0">
              <Link
                href={resumeHref}
                onClick={() => handleResumeOrStart(item)}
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
                className={`h-8 w-8 rounded-full hover:bg-emerald-600/80 hover:text-white flex items-center justify-center transition-colors ${popupIconBtnBase}`}
              >
                <CheckCircle className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleDismissWatching(item)}
                aria-label={`Remove ${item.title} from currently watching`}
                title="Hide"
                className={`h-8 w-8 rounded-full hover:bg-red-500/80 hover:text-white flex items-center justify-center transition-colors ${popupIconBtnBase}`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      });
    }

    if (dockMode === 'watchlist') {
      if (watchlistItems.length === 0) return renderEmptyState(true);
      return watchlistItems.map((item) => {
        const poster = getTMDBImageUrl(item.poster_path, 'w185');
        const playHref = buildResumeHref(item);

        return (
          <div
            key={`popup-watchlist-${item.type}-${item.id}`}
            data-dock-row
            className={`flex items-center gap-3 p-2 rounded-xl transition-colors ${popupRowHoverClass}`}
          >
            <Link
              href={`/detail/${item.type}/${item.id}`}
              onClick={closePanel}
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
                    <Bookmark className="w-4 h-4" />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className={`text-sm font-semibold truncate ${popupTitleClass}`}>{item.title}</p>
                <p className="text-xs text-purple-300/85 mt-0.5 truncate">
                  {item.type === 'movie' ? 'Movie' : 'TV Show'} • Watchlist
                </p>
              </div>
            </Link>

            <div className="flex items-center gap-1 shrink-0">
              <Link
                href={playHref}
                onClick={() => handleResumeOrStart(item)}
                aria-label={`Play ${item.title}`}
                title="Play Now"
                className="h-8 px-2.5 rounded-full bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold inline-flex items-center gap-1 shadow-md transition-transform active:scale-95"
              >
                <Play className="w-3 h-3" fill="white" />
                Play
              </Link>
              <button
                type="button"
                onClick={() => handleMarkDone(item)}
                aria-label={`Mark ${item.title} as watched`}
                title="Mark as Watched"
                className={`h-8 w-8 rounded-full hover:bg-emerald-600/80 hover:text-white flex items-center justify-center transition-colors ${popupIconBtnBase}`}
              >
                <CheckCircle className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => removeFromWatchlist(item.id, item.type)}
                aria-label={`Remove ${item.title} from watchlist`}
                title="Remove"
                className={`h-8 w-8 rounded-full hover:bg-red-500/80 hover:text-white flex items-center justify-center transition-colors ${popupIconBtnBase}`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      });
    }

    // Upcoming mode in popup
    if (allUpcomingSorted.length === 0) return renderEmptyState(true);
    if (filteredUpcomingItems.length === 0) {
      return (
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-3 flex items-center justify-between gap-2">
          <span className={`text-xs ${popupSubClass}`}>
            No {upcomingVenueFilter} items right now.
          </span>
          <button
            type="button"
            onClick={() => setUpcomingVenueFilter('all')}
            className="text-xs font-medium text-amber-300 hover:text-amber-200"
          >
            Show All
          </button>
        </div>
      );
    }

    return filteredUpcomingItems.map((item) => {
      const poster = getTMDBImageUrl(item.poster_path, 'w185');
      const countdown = getReleaseCountdown(item.releaseDate, item.venue);
      const isOut = countdown.status === 'released' || countdown.status === 'today';
      const epTag =
        item.kind === 'episode' && item.season && item.episode
          ? `S${item.season} E${item.episode}`
          : null;
      const venueLabel =
        item.venue === 'cinema'
          ? item.platform
            ? `Cinema • ${item.platform}`
            : 'Cinema Hall'
          : item.platform || 'OTT';
      const subText = [
        countdown.formattedDate,
        item.episodeName || item.note || (item.source ? SOURCE_LABELS[item.source] : ''),
      ]
        .filter(Boolean)
        .join(' • ');

      return (
        <div
          key={`popup-upcoming-${item.type}-${item.id}`}
          data-dock-row
          className={`flex items-center gap-3 p-2 rounded-xl transition-colors ${popupRowHoverClass}`}
        >
          <Link
            href={`/detail/${item.type}/${item.id}`}
            onClick={closePanel}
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
                <div className="w-full h-full flex items-center justify-center text-amber-400/70">
                  {item.venue === 'cinema' ? (
                    <Popcorn className="w-4 h-4" />
                  ) : (
                    <Tv className="w-4 h-4" />
                  )}
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className={`text-sm font-semibold truncate ${popupTitleClass}`}>{item.title}</p>
              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                <span
                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                    isOut
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : countdown.isReleaseWeek
                        ? 'bg-amber-500/25 text-amber-200'
                        : 'bg-white/[0.08] text-white/75'
                  }`}
                >
                  {countdown.badgeLabel}
                </span>
                {epTag && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-sky-500/20 text-sky-300">
                    {epTag}
                  </span>
                )}
                <span className="text-[11px] text-amber-300/90 truncate">{venueLabel}</span>
              </div>
              {subText && (
                <p className={`text-[11px] mt-0.5 truncate ${popupSubClass}`}>{subText}</p>
              )}
            </div>
          </Link>

          <div className="flex items-center gap-1 shrink-0">
            {isOut && item.venue === 'ott' && (
              <Link
                href={buildResumeHref(item)}
                onClick={() => handleResumeOrStart(item)}
                aria-label={`Watch ${item.title}`}
                title={epTag ? `Watch ${epTag}` : 'Watch Now'}
                className="h-8 px-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold inline-flex items-center gap-1 shadow-md transition-transform active:scale-95"
              >
                <Play className="w-3 h-3" fill="currentColor" />
                Watch
              </Link>
            )}
            {!isOut && item.releaseDate && (
              <button
                type="button"
                onClick={() => downloadReleaseCalendarReminder(item)}
                aria-label={`Add ${item.title} to calendar`}
                title="Add to Calendar (.ics)"
                className={`h-8 w-8 rounded-full hover:bg-amber-500/80 text-amber-300 hover:text-black flex items-center justify-center transition-colors ${
                  isMovieThemed ? 'bg-secondary/75' : 'bg-white/[0.06]'
                }`}
              >
                <Calendar className="w-4 h-4" />
              </button>
            )}
            {isOut && item.kind !== 'episode' && (
              <button
                type="button"
                onClick={() => handleMarkDone(item)}
                aria-label={`Mark ${item.title} as watched`}
                title="Mark as Watched"
                className={`h-8 w-8 rounded-full hover:bg-emerald-600/80 hover:text-white flex items-center justify-center transition-colors ${popupIconBtnBase}`}
              >
                <CheckCircle className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => handleRemoveOrDismissUpcoming(item)}
              aria-label={`Hide ${item.title}`}
              title={item.isManual ? 'Remove' : 'Hide'}
              className={`h-8 w-8 rounded-full hover:bg-red-500/80 hover:text-white flex items-center justify-center transition-colors ${popupIconBtnBase}`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      );
    });
  };

  return (
    <>
      {/* ── Top-of-Home Dock Strip (Watching Now / Watchlist / Upcoming) ── */}
      {showTopBar && (
        <section
          aria-label={currentMeta.label}
          className={`mb-5 transition-all duration-300 ${
            isScrolled
              ? 'opacity-40 scale-[0.985] pointer-events-none'
              : 'opacity-100 scale-100'
          }`}
        >
          <div className="group/dock rounded-2xl border border-white/10 bg-[#151519]/85 backdrop-blur-xl px-3.5 py-3 sm:px-4 sm:py-3.5 shadow-[0_10px_32px_rgba(0,0,0,0.35)]">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              {renderModeSwitcherHeader('top')}

              <Link
                href={currentMeta.footerLinkHref}
                className="text-[11px] font-medium text-white/50 hover:text-white transition-colors inline-flex items-center gap-1 shrink-0"
              >
                {currentMeta.footerLinkLabel}
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {renderVenueFilterChips()}

            <div ref={topListRef} className="will-change-transform">
              {renderTopBarItems()}
            </div>
          </div>
        </section>
      )}

      {/* ── Collapsed Compact Floating Dot (appears on scroll / other pages) ── */}
      <button
        ref={dotRef}
        type="button"
        onClick={openPanel}
        aria-label={`${currentMeta.label}: ${primaryDotPreview.title}${
          primaryDotPreview.count > 1 ? ` and ${primaryDotPreview.count - 1} more` : ''
        }. Tap to view.`}
        aria-expanded={isDotExpanded}
        title={`${currentMeta.label}: ${primaryDotPreview.title}`}
        style={{ opacity: 0, pointerEvents: 'none' }}
        className={`fixed top-[74px] right-4 sm:right-6 z-30 group h-11 w-11 rounded-full p-[3px] border backdrop-blur-xl shadow-[0_10px_30px_rgba(0,0,0,0.65)] transition-colors flex items-center justify-center will-change-transform ${
          isMovieThemed
            ? 'bg-[color-mix(in_srgb,var(--card)_92%,transparent)] border-border hover:border-primary/70 movie-theme-transition'
            : 'bg-[#141418]/92 border-white/20 hover:border-white/35'
        }`}
      >
        <div className="relative h-full w-full rounded-full overflow-hidden bg-zinc-800 flex items-center justify-center">
          {primaryPoster ? (
            <Image
              src={primaryPoster}
              alt={primaryDotPreview.title}
              fill
              sizes="40px"
              className="object-cover group-hover:scale-110 transition-transform duration-200"
            />
          ) : dockMode === 'upcoming' ? (
            <Popcorn className="w-4 h-4 text-amber-400" />
          ) : dockMode === 'watchlist' ? (
            <Bookmark className="w-4 h-4 text-purple-400" />
          ) : (
            <Play
              className={`w-4 h-4 ${isMovieThemed ? 'movie-themed-link' : 'text-[#0A84FF]'}`}
              fill="currentColor"
            />
          )}
          <div className="absolute inset-0 bg-black/25 group-hover:bg-black/15 transition-colors flex items-center justify-center">
            {dockMode === 'upcoming' ? (
              <CalendarClock className="w-3.5 h-3.5 text-amber-300 drop-shadow" />
            ) : dockMode === 'watchlist' ? (
              <Bookmark className="w-3 h-3 text-purple-200 drop-shadow" fill="currentColor" />
            ) : (
              <Play className="w-3 h-3 text-white drop-shadow" fill="white" />
            )}
          </div>
        </div>

        {/* Live pulsing status dot colored to the active mode */}
        <span className="absolute -bottom-0.5 -left-0.5 flex h-3 w-3">
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${currentMeta.pingBg}`}
          />
          <span
            className={`relative inline-flex rounded-full h-3 w-3 ring-2 ${currentMeta.dotBg} ${
              isMovieThemed ? 'ring-background' : 'ring-[#0d0d0d]'
            }`}
          />
        </span>

        {/* Count pill if active mode has multiple titles */}
        {activeModeCount > 1 && (
          <span
            className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center ring-2 ${
              isMovieThemed
                ? 'movie-accent-btn ring-background'
                : 'bg-[#0A84FF] text-white ring-[#0d0d0d]'
            }`}
          >
            {activeModeCount}
          </span>
        )}
      </button>

      {/* ── Expanded Floating Card (Butter-Smooth Dot-to-Card Morph) ────────── */}
      {isPanelMounted && (
        <>
          <div
            ref={backdropRef}
            onClick={closePanel}
            style={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/45"
            aria-hidden="true"
          />

          <div
            ref={panelRef}
            role="dialog"
            aria-label={currentMeta.label}
            style={{
              opacity: 0,
              transformOrigin: 'calc(100% - 22px) 22px',
            }}
            className={`group/dock fixed top-[74px] right-4 sm:right-6 z-[45] w-[min(calc(100vw-2rem),370px)] rounded-2xl border backdrop-blur-xl shadow-[0_24px_60px_rgba(0,0,0,0.8)] overflow-hidden ${
              isMovieThemed
                ? 'border-border bg-[color-mix(in_srgb,var(--popover)_96%,transparent)] text-foreground'
                : 'border-white/15 bg-[#141418]/96'
            }`}
          >
            {/* Header (Swipeable on mobile, Hover Prev/Next on desktop) */}
            <div
              className={`flex items-center justify-between gap-2 px-3.5 py-3 border-b ${
                isMovieThemed ? 'border-border' : 'border-white/10'
              }`}
            >
              {renderModeSwitcherHeader('popup')}

              <button
                type="button"
                onClick={closePanel}
                aria-label="Minimize to dot"
                title="Minimize"
                className={`h-7 w-7 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                  isMovieThemed
                    ? 'bg-secondary/75 hover:bg-secondary text-foreground/80 hover:text-foreground'
                    : 'bg-white/[0.08] hover:bg-white/15 text-white/75 hover:text-white'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Items list (vertical scroll + strict-lock horizontal swipe on mobile) */}
            <div
              {...popupBodySwipe}
              style={{ touchAction: 'pan-y' }}
              className="max-h-[60vh] overflow-y-auto p-2"
            >
              {renderVenueFilterChips()}
              <div
                ref={popupListRef}
                className={`divide-y space-y-1 will-change-transform ${
                  isMovieThemed ? 'divide-border/45' : 'divide-white/[0.06]'
                }`}
              >
                {renderPopupItems()}
              </div>
            </div>

            {/* Footer */}
            <div
              className={`px-3.5 py-2.5 border-t flex items-center justify-between gap-2 ${
                isMovieThemed
                  ? 'border-border bg-secondary/35'
                  : 'border-white/10 bg-white/[0.02]'
              }`}
            >
              <span
                className={`text-[11px] truncate ${
                  isMovieThemed ? 'text-muted-foreground' : 'text-white/45'
                }`}
              >
                {!hasSwipedDockHeader
                  ? 'Swipe title to switch • Watching / Watchlist / Upcoming'
                  : dockMode === 'upcoming'
                    ? 'Auto-synced from your lists + Cinema plans'
                    : 'Tap a title for details or Play'}
              </span>
              <Link
                href={currentMeta.footerLinkHref}
                onClick={closePanel}
                className={`inline-flex items-center gap-1 text-xs font-medium transition-colors shrink-0 ${
                  isMovieThemed
                    ? 'movie-themed-link'
                    : 'text-[#60A5FA] hover:text-white'
                }`}
              >
                {dockMode === 'watchlist' ? (
                  <Bookmark className="w-3.5 h-3.5" />
                ) : dockMode === 'upcoming' ? (
                  <CalendarClock className="w-3.5 h-3.5" />
                ) : (
                  <History className="w-3.5 h-3.5" />
                )}
                {currentMeta.footerLinkLabel}
              </Link>
            </div>
          </div>
        </>
      )}
    </>
  );
}
