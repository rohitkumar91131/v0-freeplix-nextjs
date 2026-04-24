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
import SearchFilters from '@/components/search-filters';

type MediaType = 'movies' | 'tv' | 'search';
type FilterType = 'all' | 'movies' | 'tv';

export default function HomePage() {
  const router = useRouter();
  const { apiKey } = useAppStore();
  const [activeTab, setActiveTab] = useState<MediaType>('movies');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFilter, setSearchFilter] = useState<FilterType>('all');
  const [movies, setMovies] = useState<TMDBMovie[]>([]);
  const [tvShows, setTvShows] = useState<TMDBTVShow[]>([]);
  const [searchResults, setSearchResults] = useState<(TMDBMovie | TMDBTVShow)[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hydrated, setHydrated] = useState(false);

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

      setSearchResults([...results.movies, ...results.tvShows]);
      setError('');
    } catch (err) {
      setError('Search failed. Please try again.');
      console.error(err);
    } finally {
      setLoading(false);
    }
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
            <SearchFilters activeFilter={searchFilter} onFilterChange={setSearchFilter} />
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
              <div className="text-center py-8">Loading...</div>
            ) : (
              <MediaGrid items={movies} type="movie" />
            )}
          </TabsContent>

          <TabsContent value="tv">
            {loading && activeTab === 'tv' ? (
              <div className="text-center py-8">Loading...</div>
            ) : (
              <MediaGrid items={tvShows} type="tv" />
            )}
          </TabsContent>

          {searchQuery && (
            <TabsContent value="search">
              {loading && activeTab === 'search' ? (
                <div className="text-center py-8">Searching...</div>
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
