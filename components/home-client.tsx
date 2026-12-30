'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import gsap from 'gsap';
import type { TMDBMovie, TMDBTVShow, TMDBPersonSummary } from '@/lib/tmdb';
import type { NewReleaseItem } from '@/lib/tmdb-server';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import SearchResults from '@/components/search-results';
import AllMoviesSection from '@/components/all-movies-section';
import AllShowsSection from '@/components/all-shows-section';
import NewReleasesSection from '@/components/new-releases-section';
import Header from '@/components/header';
import ScrollToTopButton from '@/components/scroll-to-top';
import CurrentlyWatchingDock from '@/components/currently-watching-dock';
import { SkeletonGrid } from '@/components/skeletons';
import { GroqRecommendations } from '@/components/groq-recommendations';
import { fetchSearch } from '@/lib/api';
import { ENABLE_AI_FEATURES } from '@/lib/features';
import { useAppStore, type PersistedHomeTab } from '@/lib/store';
import { Flame, Sparkles, Film, Tv, Search } from '@/components/icons';

export type HomeTab = 'new' | 'movies' | 'tv' | 'all-movies' | 'search';

const HOME_TAB_COOKIE = 'freeplix_home_tab';

function saveHomeTabCookie(tab: PersistedHomeTab) {
  if (typeof document === 'undefined') return;
  document.cookie = `${HOME_TAB_COOKIE}=${tab}; path=/; max-age=31536000; SameSite=Lax`;
}

interface HomeClientProps {
  initialTab: HomeTab;
  hasExplicitTab?: boolean;
  initialQuery: string;
  initialSearchResults: (TMDBMovie | TMDBTVShow)[];
  initialSearchPeople?: TMDBPersonSummary[];
  initialNewReleases: NewReleaseItem[];
  initialNewNextPage: number;
  initialNewHasMore: boolean;
  initialMovies: TMDBMovie[];
  initialMoviesNextPage: number;
  initialMoviesHasMore: boolean;
  initialShows: TMDBTVShow[];
  initialShowsNextPage: number;
  initialShowsHasMore: boolean;
}

export default function HomeClient({
  initialTab,
  hasExplicitTab = false,
  initialQuery,
  initialSearchResults,
  initialSearchPeople = [],
  initialNewReleases,
  initialNewNextPage,
  initialNewHasMore,
  initialMovies,
  initialMoviesNextPage,
  initialMoviesHasMore,
  initialShows,
  initialShowsNextPage,
  initialShowsHasMore,
}: HomeClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const savedHomeTab = useAppStore((s) => s.activeHomeTab);
  const setSavedHomeTab = useAppStore((s) => s.setActiveHomeTab);
  const [activeTab, setActiveTab] = useState<HomeTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [searchResults, setSearchResults] = useState<(TMDBMovie | TMDBTVShow)[]>(initialSearchResults);
  const [searchPeople, setSearchPeople] = useState<TMDBPersonSummary[]>(initialSearchPeople);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const lastFetchedQueryRef = useRef(initialQuery);
  const tabContentRef = useRef<HTMLDivElement>(null);
  const hasMountedTabRef = useRef(false);
  const userChangedTabRef = useRef(false);

  const persistTab = useCallback(
    (tab: HomeTab) => {
      if (tab === 'search') return;
      setSavedHomeTab(tab);
      saveHomeTabCookie(tab);
    },
    [setSavedHomeTab]
  );

  const handleTabChange = useCallback(
    (value: string) => {
      const nextTab = value as HomeTab;
      userChangedTabRef.current = true;
      setActiveTab(nextTab);
      persistTab(nextTab);
    },
    [persistTab]
  );

  // Sync from explicit ?tab= param
  useEffect(() => {
    const tab = searchParams.get('tab') as HomeTab | null;
    const allowedTabs: HomeTab[] = ENABLE_AI_FEATURES
      ? ['new', 'movies', 'tv', 'all-movies']
      : ['new', 'tv', 'all-movies'];
    if (tab && allowedTabs.includes(tab)) {
      userChangedTabRef.current = true;
      setActiveTab(tab);
      persistTab(tab);
    }
  }, [searchParams, persistTab]);

  // Restore persisted tab from Zustand after persist rehydration if cookie wasn't set yet
  useEffect(() => {
    if (initialQuery || hasExplicitTab || userChangedTabRef.current) return;
    if (!useAppStore.persist.hasHydrated()) return;
    const allowedTabs: PersistedHomeTab[] = ENABLE_AI_FEATURES
      ? ['new', 'movies', 'tv', 'all-movies']
      : ['new', 'tv', 'all-movies'];
    if (savedHomeTab && allowedTabs.includes(savedHomeTab)) {
      setActiveTab(savedHomeTab);
      saveHomeTabCookie(savedHomeTab);
    }
  }, [savedHomeTab, initialQuery, hasExplicitTab]);

  // Smooth GSAP panel reveal when switching tabs
  useEffect(() => {
    if (!hasMountedTabRef.current) {
      hasMountedTabRef.current = true;
      return;
    }
    const panel = tabContentRef.current;
    if (!panel || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const tween = gsap.fromTo(
      panel,
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out', clearProps: 'transform,opacity' }
    );
    return () => {
      tween.kill();
    };
  }, [activeTab]);

  // Re-run search only when URL ?q param changes after SSR
  useEffect(() => {
    const q = searchParams.get('q') || '';
    setSearchQuery(q);

    if (!q.trim()) return;
    if (q === lastFetchedQueryRef.current) {
      setActiveTab('search');
      return;
    }

    lastFetchedQueryRef.current = q;

    const runSearch = async () => {
      try {
        setLoading(true);
        setActiveTab('search');
        const results = await fetchSearch(q, 'all');
        const combined = [...results.movies, ...results.tvShows];
        setSearchResults(combined);
        setSearchPeople(results.people ?? []);
        setError('');
      } catch {
        setError('Search failed. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    runSearch();
  }, [searchParams]);

  const handleSearch = useCallback(
    (query: string) => {
      router.push(`/?q=${encodeURIComponent(query)}`);
    },
    [router]
  );

  return (
    <div className="min-h-screen bg-background">
      <Header onSearch={handleSearch} />

      <main className="container mx-auto px-4 py-6 sm:py-8">
        <CurrentlyWatchingDock showTopBar />

        {error && (
          <div className="rounded-2xl bg-red-500/10 border border-red-500/20 px-5 py-4 text-red-400 mb-6 text-sm">
            {error}
          </div>
        )}

        {/* ── Apple-style segmented tabs ──────────────────── */}
        <Tabs value={activeTab} onValueChange={handleTabChange}>
          <TabsList
            className={`mb-7 h-auto rounded-2xl p-1 gap-1 border border-white/[0.08] ${
              searchQuery
                ? 'flex w-full sm:w-fit overflow-x-auto no-scrollbar justify-start'
                : ENABLE_AI_FEATURES
                  ? 'grid grid-cols-4 w-full sm:w-fit sm:inline-flex'
                  : 'grid grid-cols-3 w-full sm:w-fit sm:inline-flex'
            }`}
            style={{ background: 'rgba(255,255,255,0.06)' }}
          >
            <TabsTrigger
              value="new"
              className="rounded-xl text-xs sm:text-sm font-medium px-2 sm:px-4 py-2 gap-1 sm:gap-1.5 shrink-0 transition-all data-[state=active]:bg-[#0A84FF] data-[state=active]:text-white data-[state=active]:shadow-sm"
            >
              <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              New
            </TabsTrigger>
            {ENABLE_AI_FEATURES && (
              <TabsTrigger
                value="movies"
                className="rounded-xl text-xs sm:text-sm font-medium px-2 sm:px-4 py-2 gap-1 sm:gap-1.5 shrink-0 transition-all data-[state=active]:bg-[#0A84FF] data-[state=active]:text-white data-[state=active]:shadow-sm"
              >
                <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                For You
              </TabsTrigger>
            )}
            <TabsTrigger
              value="all-movies"
              className="rounded-xl text-xs sm:text-sm font-medium px-2 sm:px-4 py-2 gap-1 sm:gap-1.5 shrink-0 transition-all data-[state=active]:bg-[#0A84FF] data-[state=active]:text-white data-[state=active]:shadow-sm"
            >
              <Film className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              Movies
            </TabsTrigger>
            <TabsTrigger
              value="tv"
              className="rounded-xl text-xs sm:text-sm font-medium px-2 sm:px-4 py-2 gap-1 sm:gap-1.5 shrink-0 transition-all data-[state=active]:bg-[#0A84FF] data-[state=active]:text-white data-[state=active]:shadow-sm"
            >
              <Tv className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              Shows
            </TabsTrigger>
            {searchQuery && (
              <TabsTrigger
                value="search"
                className="rounded-xl text-xs sm:text-sm font-medium px-2.5 sm:px-4 py-2 gap-1 sm:gap-1.5 shrink-0 transition-all data-[state=active]:bg-[#0A84FF] data-[state=active]:text-white data-[state=active]:shadow-sm"
              >
                <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                Results
              </TabsTrigger>
            )}
          </TabsList>

          <div ref={tabContentRef}>
            <TabsContent value="new">
              <NewReleasesSection
                initialItems={initialNewReleases}
                initialNextPage={initialNewNextPage}
                initialHasMore={initialNewHasMore}
              />
            </TabsContent>

            {ENABLE_AI_FEATURES && (
              <TabsContent value="movies">
                <GroqRecommendations />
              </TabsContent>
            )}

            <TabsContent value="all-movies">
              <AllMoviesSection
                initialMovies={initialMovies}
                initialNextPage={initialMoviesNextPage}
                initialHasMore={initialMoviesHasMore}
              />
            </TabsContent>

            <TabsContent value="tv">
              <AllShowsSection
                initialShows={initialShows}
                initialNextPage={initialShowsNextPage}
                initialHasMore={initialShowsHasMore}
              />
            </TabsContent>

            {searchQuery && (
              <TabsContent value="search">
                {loading && activeTab === 'search' ? (
                  <SkeletonGrid count={12} />
                ) : (
                  <SearchResults results={searchResults} people={searchPeople} />
                )}
              </TabsContent>
            )}
          </div>
        </Tabs>
      </main>

      <ScrollToTopButton />
    </div>
  );
}
