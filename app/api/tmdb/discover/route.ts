import { NextRequest } from 'next/server';
import {
  BrowseMode,
  getServerDiscoverMovies,
  getServerDiscoverTVShows,
  tmdbErrorResponse,
} from '@/lib/tmdb-server';
import { getServerWatchedKeys } from '@/lib/user-data-server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const mediaType = sp.get('type') === 'tv' ? 'tv' : 'movie';
    const rawMode = sp.get('mode') || 'popular';
    const mode: BrowseMode = ['popular', 'top_rated', 'trending'].includes(rawMode)
      ? (rawMode as BrowseMode)
      : 'popular';

    const parsedPage = Number(sp.get('page') || '1');
    const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;

    const rawGenre = sp.get('genre');
    const parsedGenre = rawGenre ? Number(rawGenre) : null;
    const genreId = parsedGenre && Number.isFinite(parsedGenre) ? parsedGenre : null;

    const language = sp.get('language')?.trim() || null;

    const watchedKeys = await getServerWatchedKeys();
    const data =
      mediaType === 'tv'
        ? await getServerDiscoverTVShows({ page, mode, genreId, language, watchedKeys })
        : await getServerDiscoverMovies({ page, mode, genreId, language, watchedKeys });

    return Response.json(data);
  } catch (err) {
    return tmdbErrorResponse(err);
  }
}
