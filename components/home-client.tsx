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
import { SkeletonGrid } from '@/components/skeletons';
import { GroqRecommendations } from '@/components/groq-recommendations';
import { fetchSearch } from '@/lib/api';
import { ENABLE_AI_FEATURES } from '@/lib/features';
import { Sparkles, Film, Tv, Search } from '@/components/icons';

export type HomeTab = 'new' | 'movies' | 'tv' | 'all-movies' | 'search';

interface HomeClientProps {
  initialTab: HomeTab;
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
  const [activeTab, setActiveTab] = useState<HomeTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [searchResults, setSearchResults] = useState<(TMDBMovie | TMDBTVShow)[]>(initialSearchResults);
  const [searchPeople, setSearchPeople] = useState<TMDBPersonSummary[]>(initialSearchPeople);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const lastFetchedQueryRef = useRef(initialQuery);
  const tabContentRef = useRef<HTMLDivElement>(null);
  const hasMountedTabRef = useRef(false);

  useEffect(() => {
    const tab = searchParams.get('tab') as HomeTab | null;
    const allowedTabs: HomeTab[] = ENABLE_AI_FEATURES
      ? ['new', 'movies', 'tv', 'all-movies']
      : ['new', 'tv', 'all-movies'];
    if (tab && allowedTabs.includes(tab)) {
      setActiveTab(tab);
    }
  }, [searchParams]);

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

      <main className="container mx-auto px-4 py-8">
        {error && (
          <div className="rounded-2xl bg-red-500/10 border border-red-500/20 px-5 py-4 text-red-400 mb-6 text-sm">
            {error}
          </div>
        )}

        {/* ── Apple-style segmented tabs ──────────────────── */}
        <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as HomeTab)}>
          <TabsList className="mb-8 h-auto max-w-full overflow-x-auto justify-start rounded-2xl p-1 gap-0.5" style={{ background: 'rgba(255,255,255,0.07)' }}>
            <TabsTrigger
              value="new"
              className="rounded-xl text-sm font-medium px-3 sm:px-4 py-1.5 gap-1.5 transition-colors data-[state=active]:bg-[#007AFF] data-[state=active]:text-white data-[state=active]:shadow-sm"
            >
              <Sparkles className="w-4 h-4" />
              New
            </TabsTrigger>
            {ENABLE_AI_FEATURES && (
              <TabsTrigger
                value="movies"
                className="rounded-xl text-sm font-medium px-3 sm:px-4 py-1.5 gap-1.5 transition-colors data-[state=active]:bg-[#007AFF] data-[state=active]:text-white data-[state=active]:shadow-sm"
              >
                <Sparkles className="w-4 h-4" />
                For You
              </TabsTrigger>
            )}
            <TabsTrigger
              value="all-movies"
              className="rounded-xl text-sm font-medium px-3 sm:px-4 py-1.5 gap-1.5 transition-colors data-[state=active]:bg-[#007AFF] data-[state=active]:text-white data-[state=active]:shadow-sm"
            >
              <Film className="w-4 h-4" />
              Movies
            </TabsTrigger>
            <TabsTrigger
              value="tv"
              className="rounded-xl text-sm font-medium px-3 sm:px-4 py-1.5 gap-1.5 transition-colors data-[state=active]:bg-[#007AFF] data-[state=active]:text-white data-[state=active]:shadow-sm"
            >
              <Tv className="w-4 h-4" />
              Shows
            </TabsTrigger>
            {searchQuery && (
              <TabsTrigger
                value="search"
                className="rounded-xl text-sm font-medium px-3 sm:px-4 py-1.5 gap-1.5 transition-colors data-[state=active]:bg-[#007AFF] data-[state=active]:text-white data-[state=active]:shadow-sm"
              >
                <Search className="w-4 h-4" />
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
