import { Suspense } from 'react';
import { cookies } from 'next/headers';
import HomeClient, { type HomeTab } from '@/components/home-client';
import {
  safeGetServerNewReleases,
  safeGetServerPopularMovies,
  safeGetServerPopularTVShows,
  safeGetServerSearch,
} from '@/lib/tmdb-server';
import { getServerWatchedKeys } from '@/lib/user-data-server';
import { ENABLE_AI_FEATURES } from '@/lib/features';

export const dynamic = 'force-dynamic';

interface HomePageProps {
  searchParams: Promise<{ tab?: string; q?: string }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const query = typeof params?.q === 'string' ? params.q.trim() : '';
  const rawTab = typeof params?.tab === 'string' ? params.tab : '';

  const cookieStore = await cookies();
  const savedTab = cookieStore.get('freeplix_home_tab')?.value || '';

  const allowedTabs: HomeTab[] = ENABLE_AI_FEATURES
    ? ['new', 'movies', 'tv', 'all-movies']
    : ['new', 'tv', 'all-movies'];

  const hasExplicitTab = Boolean(rawTab && allowedTabs.includes(rawTab as HomeTab));

  const initialTab: HomeTab = query
    ? 'search'
    : hasExplicitTab
      ? (rawTab as HomeTab)
      : allowedTabs.includes(savedTab as HomeTab)
        ? (savedTab as HomeTab)
        : 'new';

  // Load user's watched movies & shows on the server, then fetch & filter TMDB feeds
  const watchedKeys = await getServerWatchedKeys();

  const [newReleasesData, moviesData, showsData, searchData] =
    await Promise.all([
      safeGetServerNewReleases('all', 1, watchedKeys),
      safeGetServerPopularMovies(1, watchedKeys),
      safeGetServerPopularTVShows(1, watchedKeys),
      query
        ? safeGetServerSearch(query, 'all', 1)
        : Promise.resolve({ results: [], people: [] }),
    ]);

  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <HomeClient
        initialTab={initialTab}
        hasExplicitTab={hasExplicitTab}
        initialQuery={query}
        initialSearchResults={searchData.results}
        initialSearchPeople={searchData.people}
        initialNewReleases={newReleasesData.results}
        initialNewNextPage={newReleasesData.nextPage}
        initialNewHasMore={newReleasesData.hasMore}
        initialMovies={moviesData.results}
        initialMoviesNextPage={moviesData.nextPage}
        initialMoviesHasMore={moviesData.hasMore}
        initialShows={showsData.results}
        initialShowsNextPage={showsData.nextPage}
        initialShowsHasMore={showsData.hasMore}
      />
    </Suspense>
  );
}
