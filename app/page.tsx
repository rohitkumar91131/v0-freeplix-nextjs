'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { getTMDBClient, initializeTMDBClient, TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import SearchResults from '@/components/search-results';
import MediaGrid from '@/components/media-grid';
import Header from '@/components/header';
import AdvancedSearchFilters, { type SortType } from '@/components/advanced-search-filters';
import { SkeletonGrid } from '@/components/skeletons';
import { useInfiniteScroll } from '@/lib/hooks/useInfiniteScroll';
import { GroqRecommendations } from '@/components/groq-recommendations';

type MediaType = 'movies' | 'tv' | 'search';
type FilterType = 'all' | 'movies' | 'tv';

export default function HomePage() {
  const router = useRouter();
  const { apiKey } = useAppStore();
  const [activeTab, setActiveTab] = useState<MediaType>('movies');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFilter, setSearchFilter] = useState<FilterType>('all');
  const [sortBy, setSortBy] = useState<SortType>('popularity');
  const [movies, setMovies] = useState<TMDBMovie[]>([]);
  const [tvShows, setTvShows] = useState<TMDBTVShow[]>([]);
  const [searchResults, setSearchResults] = useState<(TMDBMovie | TMDBTVShow)[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hydrated, setHydrated] = useState(false);

  // Infinite scroll hooks
  const {
    displayedItems: displayedMovies,
    hasMore: hasMoreMovies,
    observerTarget: moviesObserverTarget,
  } = useInfiniteScroll(movies, { initialSize: 12, loadMoreSize: 12 });

  const {
    displayedItems: displayedTvShows,
    hasMore: hasMoreTvShows,
    observerTarget: tvShowsObserverTarget,
  } = useInfiniteScroll(tvShows, { initialSize: 12, loadMoreSize: 12 });

  const {
    displayedItems: displayedSearchResults,
    observerTarget: searchObserverTarget,
  } = useInfiniteScroll(searchResults, { initialSize: 12, loadMoreSize: 12 });

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;

    if (!apiKey) {
      router.push('/setup');
      return;
    }

    // Initialize TMDB client if not already initialized
    let client = getTMDBClient();
    if (!client) {
      client = initializeTMDBClient(apiKey);
    }

    const loadInitialData = async () => {
      try {
        setLoading(true);
        const tmdbClient = getTMDBClient();
        if (!tmdbClient) {
          setError('Failed to initialize TMDB client.');
          return;
        }

        const [moviesData, tvData] = await Promise.all([
          tmdbClient.getTrendingMovies(),
          tmdbClient.getPopularTVShows(),
        ]);

        setMovies(moviesData);
        setTvShows(tvData);
        setError('');
      } catch (err: any) {
        console.error('[v0] API Error:', err.message, err.response?.data);
        setError('Failed to load content. Please check your API key.');
      } finally {
        setLoading(false);
      }
    };

    loadInitialData();
  }, [apiKey, router, hydrated]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    try {
      setLoading(true);
      setActiveTab('search');
      const client = getTMDBClient();
      if (!client) return;

      const mediaType = searchFilter === 'all' ? 'all' : (searchFilter === 'movies' ? 'movie' : 'tv');
      const results = await client.searchMulti(searchQuery, mediaType as 'movie' | 'tv' | 'all');

      let combined = [...results.movies, ...results.tvShows];
      
      // Apply sorting
      combined.sort((a, b) => {
        if (sortBy === 'rating') {
          return b.vote_average - a.vote_average;
        } else if (sortBy === 'newest') {
          const dateA = 'release_date' in a ? a.release_date : a.first_air_date;
          const dateB = 'release_date' in b ? b.release_date : b.first_air_date;
          return new Date(dateB || '').getTime() - new Date(dateA || '').getTime();
        }
        // popularity (default)
        return 0;
      });

      setSearchResults(combined);
      setError('');
    } catch (err) {
      setError('Search failed. Please try again.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleResetFilters = () => {
    setSearchFilter('all');
    setSortBy('popularity');
  };

  if (!hydrated) {
    return <div className="min-h-screen bg-background"></div>;
  }

  if (!apiKey) {
    return null;
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        {/* AI Recommendations Section */}
        <div className="mb-8">
          <GroqRecommendations />
        </div>

        <form onSubmit={handleSearch} className="mb-6">
          <div className="flex gap-2 mb-4">
            <Input
              placeholder="Search movies or TV shows..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1"
            />
            <Button type="submit" disabled={loading}>
              Search
            </Button>
          </div>
          {searchQuery && (
            <AdvancedSearchFilters
              activeFilter={searchFilter}
              sortBy={sortBy}
              onFilterChange={setSearchFilter}
              onSortChange={setSortBy}
              onReset={handleResetFilters}
            />
          )}
        </form>

        {error && (
          <div className="rounded-lg bg-red-50 p-4 text-red-800 mb-6">{error}</div>
        )}

        <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as MediaType)}>
          <TabsList className="mb-6">
            <TabsTrigger value="movies">Trending Movies</TabsTrigger>
            <TabsTrigger value="tv">Popular TV Shows</TabsTrigger>
            {searchQuery && <TabsTrigger value="search">Search Results</TabsTrigger>}
          </TabsList>

          <TabsContent value="movies">
            {loading && activeTab === 'movies' ? (
              <SkeletonGrid count={12} columns={3} />
            ) : (
              <>
                <MediaGrid items={displayedMovies} type="movie" />
                {hasMoreMovies && <div ref={moviesObserverTarget} className="py-8 text-center text-gray-400">Loading more...</div>}
              </>
            )}
          </TabsContent>

          <TabsContent value="tv">
            {loading && activeTab === 'tv' ? (
              <SkeletonGrid count={12} columns={3} />
            ) : (
              <>
                <MediaGrid items={displayedTvShows} type="tv" />
                {hasMoreTvShows && <div ref={tvShowsObserverTarget} className="py-8 text-center text-gray-400">Loading more...</div>}
              </>
            )}
          </TabsContent>

          {searchQuery && (
            <TabsContent value="search">
              {loading && activeTab === 'search' ? (
                <SkeletonGrid count={12} columns={3} />
              ) : (
                <>
                  <SearchResults results={displayedSearchResults} />
                  {searchResults.length > displayedSearchResults.length && <div ref={searchObserverTarget} className="py-8 text-center text-gray-400">Loading more...</div>}
                </>
              )}
            </TabsContent>
          )}
        </Tabs>
      </main>
    </div>
  );
}
