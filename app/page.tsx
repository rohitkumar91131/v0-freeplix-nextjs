'use client';

import { useEffect, useState, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import SearchResults from '@/components/search-results';
import AllMoviesSection from '@/components/all-movies-section';
import AllShowsSection from '@/components/all-shows-section';
import NewReleasesSection from '@/components/new-releases-section';
import Header from '@/components/header';
import { SkeletonGrid } from '@/components/skeletons';
import { GroqRecommendations } from '@/components/groq-recommendations';
import { fetchSearch } from '@/lib/api';
import { ENABLE_AI_FEATURES } from '@/lib/features';

type MediaType = 'new' | 'movies' | 'tv' | 'all-movies' | 'search';

function HomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<MediaType>('new');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<(TMDBMovie | TMDBTVShow)[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
    const tab = searchParams.get('tab') as MediaType | null;
    const allowedTabs: MediaType[] = ENABLE_AI_FEATURES
      ? ['new', 'movies', 'tv', 'all-movies']
      : ['new', 'tv', 'all-movies'];
    if (tab && allowedTabs.includes(tab)) {
      setActiveTab(tab);
    }
  }, [searchParams]);

  // Run search when URL ?q param changes
  useEffect(() => {
    const q = searchParams.get('q') || '';
    setSearchQuery(q);

    if (!q.trim() || !hydrated) return;

    const runSearch = async () => {
      try {
        setLoading(true);
        setActiveTab('search');
        const results = await fetchSearch(q, 'all');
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
  }, [searchParams, hydrated]);

  const handleSearch = useCallback((query: string) => {
    router.push(`/?q=${encodeURIComponent(query)}`);
  }, [router]);

  if (!hydrated) {
    return <div className="min-h-screen bg-background" />;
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
              value="new"
              className="rounded-xl text-sm font-medium px-4 py-1.5 transition-all data-[state=active]:bg-[#007AFF] data-[state=active]:text-white data-[state=active]:shadow-sm"
            >
              ✨ New
            </TabsTrigger>
            {ENABLE_AI_FEATURES && (
              <TabsTrigger
                value="movies"
                className="rounded-xl text-sm font-medium px-4 py-1.5 transition-all data-[state=active]:bg-[#007AFF] data-[state=active]:text-white data-[state=active]:shadow-sm"
              >
                ✦ For You
              </TabsTrigger>
            )}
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

          <TabsContent value="new">
            <NewReleasesSection />
          </TabsContent>

          {ENABLE_AI_FEATURES && (
            <TabsContent value="movies">
              <GroqRecommendations />
            </TabsContent>
          )}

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
