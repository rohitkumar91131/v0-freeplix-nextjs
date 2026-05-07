'use client';

import { useEffect, useState, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { getTMDBClient, initializeTMDBClient, TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import SearchResults from '@/components/search-results';
import AllMoviesSection from '@/components/all-movies-section';
import AllShowsSection from '@/components/all-shows-section';
import Header from '@/components/header';
import { SkeletonGrid } from '@/components/skeletons';
import { GroqRecommendations } from '@/components/groq-recommendations';
import { useMainPageState } from '@/lib/hooks/useMainPageState';
import SetupScreen from '@/components/setup-screen';

type MediaType = 'movies' | 'tv' | 'all-movies' | 'search';

function HomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { apiKey } = useAppStore();
  const { state: mainPageState, setState: setMainPageState } = useMainPageState();
  const [activeTab, setActiveTab] = useState<MediaType>('movies');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<(TMDBMovie | TMDBTVShow)[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
    // Set initial tab from URL param
    const tab = searchParams.get('tab') as MediaType | null;
    if (tab && ['movies', 'tv', 'all-movies'].includes(tab)) {
      setActiveTab(tab);
      return;
    }
    // "search" tab is URL-driven via `?q=` and should not be restored without a query.
    setActiveTab(mainPageState.activeTab === 'search' ? 'movies' : mainPageState.activeTab);
  }, [searchParams, mainPageState.activeTab]);

  useEffect(() => {
    if (!hydrated) return;

    const envKey = process.env.NEXT_PUBLIC_TMDB_API_KEY;
    const activeKey = envKey || apiKey;

    if (!activeKey) {
      return;
    }
    if (!getTMDBClient()) {
      initializeTMDBClient(activeKey);
    }
  }, [apiKey, router, hydrated]);

  // Run search when URL ?q param changes
  useEffect(() => {
    const q = searchParams.get('q') || '';
    setSearchQuery(q);

    const envKey = process.env.NEXT_PUBLIC_TMDB_API_KEY;
    const activeKey = envKey || apiKey;
    if (!q.trim() || !hydrated || !activeKey) return;

    const runSearch = async () => {
      try {
        setLoading(true);
        setActiveTab('search');
        const client = getTMDBClient();
        if (!client) return;

        const results = await client.searchMulti(q, 'all');
        const combined = [...results.movies, ...results.tvShows];
        setSearchResults(combined);
        setError('');
      } catch {
        setError('Search failed. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    runSearch();
  }, [searchParams, hydrated, apiKey]);

  const handleSearch = useCallback((query: string) => {
    router.push(`/?q=${encodeURIComponent(query)}`);
  }, [router]);

  useEffect(() => {
    setMainPageState({ activeTab });
  }, [activeTab, setMainPageState]);

  useEffect(() => {
    if (!hydrated) return;
    const q = searchParams.get('q');
    if (q) return;
    if (mainPageState.scrollY > 0) {
      requestAnimationFrame(() => {
        window.scrollTo({ top: mainPageState.scrollY, behavior: 'auto' });
      });
    }
  }, [hydrated, mainPageState.scrollY, searchParams]);

  useEffect(() => {
    if (!hydrated) return;
    const handleScroll = () => {
      setMainPageState({ scrollY: window.scrollY });
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [hydrated, setMainPageState]);

  if (!hydrated) {
    return <div className="min-h-screen bg-background" />;
  }

  const envKey = process.env.NEXT_PUBLIC_TMDB_API_KEY;
  if (!envKey && !apiKey) {
    return <SetupScreen />;
  }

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
        <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as MediaType)}>
          <TabsList className="mb-8 rounded-2xl p-1 gap-0.5" style={{ background: 'rgba(255,255,255,0.07)' }}>
            <TabsTrigger
              value="movies"
              className="rounded-xl text-sm font-medium px-4 py-1.5 transition-all data-[state=active]:bg-[#007AFF] data-[state=active]:text-white data-[state=active]:shadow-sm"
            >
              ✦ For You
            </TabsTrigger>
            <TabsTrigger
              value="all-movies"
              className="rounded-xl text-sm font-medium px-4 py-1.5 transition-all data-[state=active]:bg-[#007AFF] data-[state=active]:text-white data-[state=active]:shadow-sm"
            >
              🎬 Movies
            </TabsTrigger>
            <TabsTrigger
              value="tv"
              className="rounded-xl text-sm font-medium px-4 py-1.5 transition-all data-[state=active]:bg-[#007AFF] data-[state=active]:text-white data-[state=active]:shadow-sm"
            >
              📺 Shows
            </TabsTrigger>
            {searchQuery && (
              <TabsTrigger
                value="search"
                className="rounded-xl text-sm font-medium px-4 py-1.5 transition-all data-[state=active]:bg-[#007AFF] data-[state=active]:text-white data-[state=active]:shadow-sm"
              >
                🔍 Results
              </TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="movies">
            <GroqRecommendations />
          </TabsContent>

          <TabsContent value="all-movies">
            <AllMoviesSection />
          </TabsContent>

          <TabsContent value="tv">
            <AllShowsSection />
          </TabsContent>

          {searchQuery && (
            <TabsContent value="search">
              {loading && activeTab === 'search' ? (
                <SkeletonGrid count={12} columns={3} />
              ) : (
                <SearchResults results={searchResults} />
              )}
            </TabsContent>
          )}
        </Tabs>
      </main>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background flex items-center justify-center text-white/40 text-sm">Loading…</div>}>
      <HomeContent />
    </Suspense>
  );
}
