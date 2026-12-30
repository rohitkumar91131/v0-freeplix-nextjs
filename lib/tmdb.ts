import axios, { AxiosInstance } from 'axios';

const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';

interface TMDBImageAsset {
  file_path: string;
  width: number;
  height: number;
  aspect_ratio: number;
  iso_639_1?: string | null;
  vote_average?: number;
  vote_count?: number;
}

interface TMDBVideo {
  id: string;
  key: string;
  site: string;
  type: string;
  official?: boolean;
  name: string;
  published_at?: string;
}

interface TMDBCastMember {
  id: number;
  name: string;
  character?: string;
  profile_path: string | null;
  order?: number;
  total_episode_count?: number;
  roles?: Array<{ character: string; episode_count: number }>;
}

interface TMDBCrewMember {
  id: number;
  name: string;
  job?: string;
  department?: string;
  profile_path: string | null;
  jobs?: Array<{ job: string; episode_count: number }>;
}

interface TMDBWatchProvider {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
  display_priority?: number;
}

interface TMDBWatchProviderRegion {
  link?: string;
  flatrate?: TMDBWatchProvider[];
  rent?: TMDBWatchProvider[];
  buy?: TMDBWatchProvider[];
  free?: TMDBWatchProvider[];
  ads?: TMDBWatchProvider[];
}

interface TMDBReview {
  id: string;
  author: string;
  content: string;
  created_at: string;
  url?: string;
  author_details?: {
    name?: string;
    username?: string;
    avatar_path?: string | null;
    rating?: number | null;
  };
}

interface TMDBProductionCompany {
  id: number;
  name: string;
  logo_path: string | null;
  origin_country?: string;
}

interface TMDBNetwork {
  id: number;
  name: string;
  logo_path: string | null;
  origin_country?: string;
}

interface TMDBSeasonSummary {
  id?: number;
  season_number: number;
  name: string;
  overview?: string;
  episode_count: number;
  poster_path: string | null;
  air_date?: string | null;
  vote_average?: number;
}

interface TMDBEpisodeSummary {
  id?: number;
  episode_number: number;
  season_number?: number;
  name: string;
  overview: string;
  still_path: string | null;
  air_date: string | null;
  runtime?: number | null;
  vote_average?: number;
  vote_count?: number;
  crew?: TMDBCrewMember[];
  guest_stars?: TMDBCastMember[];
}

interface TMDBExternalIds {
  imdb_id?: string | null;
  instagram_id?: string | null;
  twitter_id?: string | null;
  facebook_id?: string | null;
  wikidata_id?: string | null;
}

interface TMDBMovie {
  id: number;
  title: string;
  original_title?: string;
  tagline?: string;
  status?: string;
  poster_path: string | null;
  backdrop_path: string | null;
  overview: string;
  release_date: string;
  vote_average: number;
  vote_count?: number;
  popularity?: number;
  runtime?: number;
  budget?: number;
  revenue?: number;
  original_language?: string;
  homepage?: string | null;
  imdb_id?: string | null;
  genres?: { id: number; name: string }[];
  spoken_languages?: Array<{ english_name: string; iso_639_1: string; name: string }>;
  production_companies?: TMDBProductionCompany[];
  production_countries?: Array<{ iso_3166_1: string; name: string }>;
  belongs_to_collection?: {
    id: number;
    name: string;
    poster_path: string | null;
    backdrop_path: string | null;
  } | null;
  credits?: {
    cast: TMDBCastMember[];
    crew?: TMDBCrewMember[];
  };
  videos?: {
    results: TMDBVideo[];
  };
  images?: {
    backdrops: TMDBImageAsset[];
    posters: TMDBImageAsset[];
    logos: TMDBImageAsset[];
  };
  release_dates?: {
    results: Array<{
      iso_3166_1: string;
      release_dates: Array<{ certification: string; type: number; release_date: string }>;
    }>;
  };
  'watch/providers'?: {
    results: Record<string, TMDBWatchProviderRegion>;
  };
  keywords?: {
    keywords?: Array<{ id: number; name: string }>;
  };
  reviews?: {
    results: TMDBReview[];
  };
  similar?: {
    results: TMDBMovie[];
  };
  recommendations?: {
    results: TMDBMovie[];
  };
  external_ids?: TMDBExternalIds;
}

interface TMDBTVShow {
  id: number;
  name: string;
  original_name?: string;
  tagline?: string;
  status?: string;
  type?: string;
  poster_path: string | null;
  backdrop_path: string | null;
  overview: string;
  first_air_date: string;
  last_air_date?: string | null;
  vote_average: number;
  vote_count?: number;
  popularity?: number;
  original_language?: string;
  origin_country?: string[];
  homepage?: string | null;
  genres?: { id: number; name: string }[];
  number_of_seasons?: number;
  number_of_episodes?: number;
  episode_run_time?: number[];
  seasons?: TMDBSeasonSummary[];
  created_by?: Array<{ id: number; name: string; profile_path: string | null }>;
  networks?: TMDBNetwork[];
  production_companies?: TMDBProductionCompany[];
  spoken_languages?: Array<{ english_name: string; iso_639_1: string; name: string }>;
  last_episode_to_air?: TMDBEpisodeSummary | null;
  next_episode_to_air?: TMDBEpisodeSummary | null;
  credits?: {
    cast: TMDBCastMember[];
    crew?: TMDBCrewMember[];
  };
  aggregate_credits?: {
    cast: TMDBCastMember[];
    crew?: TMDBCrewMember[];
  };
  videos?: {
    results: TMDBVideo[];
  };
  images?: {
    backdrops: TMDBImageAsset[];
    posters: TMDBImageAsset[];
    logos: TMDBImageAsset[];
  };
  content_ratings?: {
    results: Array<{ iso_3166_1: string; rating: string }>;
  };
  'watch/providers'?: {
    results: Record<string, TMDBWatchProviderRegion>;
  };
  keywords?: {
    results?: Array<{ id: number; name: string }>;
  };
  reviews?: {
    results: TMDBReview[];
  };
  similar?: {
    results: TMDBTVShow[];
  };
  recommendations?: {
    results: TMDBTVShow[];
  };
  external_ids?: TMDBExternalIds;
}

interface TMDBSeasonDetails {
  id?: number;
  season_number: number;
  name: string;
  overview: string;
  air_date: string | null;
  poster_path: string | null;
  vote_average?: number;
  episodes: TMDBEpisodeSummary[];
  images?: {
    posters: TMDBImageAsset[];
  };
  videos?: {
    results: TMDBVideo[];
  };
  credits?: {
    cast: TMDBCastMember[];
    crew?: TMDBCrewMember[];
  };
}

interface TMDBEpisodeDetails extends TMDBEpisodeSummary {
  images?: {
    stills: TMDBImageAsset[];
  };
  videos?: {
    results: TMDBVideo[];
  };
  credits?: {
    cast: TMDBCastMember[];
    crew: TMDBCrewMember[];
    guest_stars: TMDBCastMember[];
  };
}

interface TMDBCollection {
  id: number;
  name: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  parts: TMDBMovie[];
  images?: {
    backdrops: TMDBImageAsset[];
    posters: TMDBImageAsset[];
  };
}

interface TMDBPersonCredit {
  id: number;
  media_type: 'movie' | 'tv';
  title?: string;
  name?: string;
  poster_path: string | null;
  backdrop_path?: string | null;
  overview: string;
  release_date?: string;
  first_air_date?: string;
  vote_average: number;
  vote_count?: number;
  popularity?: number;
  character?: string;
  job?: string;
  department?: string;
  episode_count?: number;
  credit_id?: string;
}

interface TMDBPersonExternalIds extends TMDBExternalIds {}

interface TMDBPersonImage extends TMDBImageAsset {}

interface TMDBTaggedImage extends TMDBImageAsset {
  id?: string;
  media_type?: 'movie' | 'tv';
  media?: {
    id?: number;
    title?: string;
    name?: string;
  };
}

interface TMDBPersonSummary {
  id: number;
  name: string;
  profile_path: string | null;
  known_for_department?: string | null;
  popularity?: number;
  known_for?: Array<{ id: number; title?: string; name?: string; media_type?: string }>;
}

interface TMDBPerson {
  id: number;
  name: string;
  biography: string;
  birthday: string | null;
  deathday: string | null;
  place_of_birth: string | null;
  known_for_department: string | null;
  profile_path: string | null;
  popularity: number;
  gender?: number;
  also_known_as?: string[];
  homepage?: string | null;
  external_ids?: TMDBPersonExternalIds;
  images?: {
    profiles: TMDBPersonImage[];
  };
  tagged_images?: {
    results: TMDBTaggedImage[];
  };
  combined_credits?: {
    cast: TMDBPersonCredit[];
    crew: TMDBPersonCredit[];
  };
}

interface DiscoverParams {
  page?: number;
  genreId?: number | null;
  language?: string | null;
  sortBy?: string;
}

class TMDBClient {
  private client: AxiosInstance;

  constructor(apiKey: string) {
    this.client = axios.create({
      baseURL: TMDB_BASE_URL,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json;charset=utf-8',
      },
    });
  }

  async getPopularMovies(page = 1) {
    const response = await this.client.get<{ results: TMDBMovie[] }>('/movie/popular', {
      params: { page },
    });
    return response.data.results;
  }

  async getPopularMoviesPage(page = 1) {
    const response = await this.client.get<{ results: TMDBMovie[]; total_pages: number }>(
      '/movie/popular',
      { params: { page } }
    );
    return response.data;
  }

  async getTopRatedMoviesPage(page = 1) {
    const response = await this.client.get<{ results: TMDBMovie[]; total_pages: number }>(
      '/movie/top_rated',
      { params: { page } }
    );
    return response.data;
  }

  async getTrendingMovies(page = 1) {
    const response = await this.client.get<{ results: TMDBMovie[] }>('/trending/movie/week', {
      params: { page },
    });
    return response.data.results;
  }

  async getTrendingMoviesPage(page = 1) {
    const response = await this.client.get<{ results: TMDBMovie[]; total_pages: number }>(
      '/trending/movie/week',
      { params: { page } }
    );
    return response.data;
  }

  async getTrendingTVShows(page = 1) {
    const response = await this.client.get<{ results: TMDBTVShow[] }>('/trending/tv/week', {
      params: { page },
    });
    return response.data.results;
  }

  async getTrendingTVShowsPage(page = 1) {
    const response = await this.client.get<{ results: TMDBTVShow[]; total_pages: number }>(
      '/trending/tv/week',
      { params: { page } }
    );
    return response.data;
  }

  async getPopularTVShows(page = 1) {
    const response = await this.client.get<{ results: TMDBTVShow[] }>('/tv/popular', {
      params: { page },
    });
    return response.data.results;
  }

  async getPopularTVShowsPage(page = 1) {
    const response = await this.client.get<{ results: TMDBTVShow[]; total_pages: number }>(
      '/tv/popular',
      { params: { page } }
    );
    return response.data;
  }

  async getTopRatedTVShowsPage(page = 1) {
    const response = await this.client.get<{ results: TMDBTVShow[]; total_pages: number }>(
      '/tv/top_rated',
      { params: { page } }
    );
    return response.data;
  }

  async getNowPlayingMovies(page = 1) {
    const response = await this.client.get<{ results: TMDBMovie[]; total_pages: number }>(
      '/movie/now_playing',
      { params: { page } }
    );
    return response.data;
  }

  async getUpcomingMovies(page = 1) {
    const response = await this.client.get<{ results: TMDBMovie[]; total_pages: number }>(
      '/movie/upcoming',
      { params: { page } }
    );
    return response.data;
  }

  async getOnTheAirTVShows(page = 1) {
    const response = await this.client.get<{ results: TMDBTVShow[]; total_pages: number }>(
      '/tv/on_the_air',
      { params: { page } }
    );
    return response.data;
  }

  async getAiringTodayTVShows(page = 1) {
    const response = await this.client.get<{ results: TMDBTVShow[]; total_pages: number }>(
      '/tv/airing_today',
      { params: { page } }
    );
    return response.data;
  }

  async discoverMoviesPage({ page = 1, genreId, language, sortBy = 'popularity.desc' }: DiscoverParams) {
    const params: Record<string, string | number> = {
      page,
      sort_by: sortBy,
      'vote_count.gte': sortBy === 'vote_average.desc' ? 200 : 10,
    };
    if (genreId) params.with_genres = genreId;
    if (language) params.with_original_language = language;
    const response = await this.client.get<{ results: TMDBMovie[]; total_pages: number }>(
      '/discover/movie',
      { params }
    );
    return response.data;
  }

  async discoverTVShowsPage({ page = 1, genreId, language, sortBy = 'popularity.desc' }: DiscoverParams) {
    const params: Record<string, string | number> = {
      page,
      sort_by: sortBy,
      'vote_count.gte': sortBy === 'vote_average.desc' ? 150 : 10,
    };
    if (genreId) params.with_genres = genreId;
    if (language) params.with_original_language = language;
    const response = await this.client.get<{ results: TMDBTVShow[]; total_pages: number }>(
      '/discover/tv',
      { params }
    );
    return response.data;
  }

  async searchMovies(query: string, page = 1) {
    const response = await this.client.get<{ results: TMDBMovie[] }>('/search/movie', {
      params: { query, page },
    });
    return response.data.results;
  }

  async searchTVShows(query: string, page = 1) {
    const response = await this.client.get<{ results: TMDBTVShow[] }>('/search/tv', {
      params: { query, page },
    });
    return response.data.results;
  }

  async searchPeople(query: string, page = 1) {
    const response = await this.client.get<{ results: TMDBPersonSummary[] }>('/search/person', {
      params: { query, page },
    });
    return response.data.results;
  }

  async searchMulti(
    query: string,
    mediaType?: 'movie' | 'tv' | 'person' | 'all',
    page = 1
  ) {
    if (mediaType === 'movie') {
      return { movies: await this.searchMovies(query, page), tvShows: [], people: [] as TMDBPersonSummary[] };
    }
    if (mediaType === 'tv') {
      return { movies: [], tvShows: await this.searchTVShows(query, page), people: [] as TMDBPersonSummary[] };
    }
    if (mediaType === 'person') {
      return { movies: [], tvShows: [], people: await this.searchPeople(query, page) };
    }

    const [movieResults, tvResults, peopleResults] = await Promise.all([
      this.searchMovies(query, page),
      this.searchTVShows(query, page),
      this.searchPeople(query, page),
    ]);
    return { movies: movieResults, tvShows: tvResults, people: peopleResults };
  }

  async getMovieDetails(movieId: number) {
    const response = await this.client.get<TMDBMovie>(`/movie/${movieId}`, {
      params: {
        append_to_response:
          'credits,videos,images,release_dates,watch/providers,keywords,reviews,similar,recommendations,external_ids',
        include_image_language: 'en,hi,null',
      },
    });
    return response.data;
  }

  async getMovieReleaseSummary(movieId: number) {
    const response = await this.client.get<TMDBMovie>(`/movie/${movieId}`, {
      params: {
        append_to_response: 'release_dates,watch/providers',
      },
    });
    return response.data;
  }

  async getMovieExternalIds(movieId: number) {
    const response = await this.client.get<TMDBExternalIds>(`/movie/${movieId}/external_ids`);
    return response.data;
  }

  async getMovieRecommendations(movieId: number, page = 1) {
    const response = await this.client.get<{ results: TMDBMovie[] }>(
      `/movie/${movieId}/recommendations`,
      { params: { page } }
    );
    return response.data.results;
  }

  async getTVShowDetails(tvId: number) {
    const response = await this.client.get<TMDBTVShow>(`/tv/${tvId}`, {
      params: {
        append_to_response:
          'credits,aggregate_credits,videos,images,content_ratings,watch/providers,keywords,reviews,similar,recommendations,external_ids',
        include_image_language: 'en,hi,null',
      },
    });
    return response.data;
  }

  async getTVReleaseSummary(tvId: number) {
    const response = await this.client.get<TMDBTVShow>(`/tv/${tvId}`, {
      params: {
        append_to_response: 'watch/providers',
      },
    });
    return response.data;
  }

  async getTVExternalIds(tvId: number) {
    const response = await this.client.get<TMDBExternalIds>(`/tv/${tvId}/external_ids`);
    return response.data;
  }

  async getTVRecommendations(tvId: number, page = 1) {
    const response = await this.client.get<{ results: TMDBTVShow[] }>(
      `/tv/${tvId}/recommendations`,
      { params: { page } }
    );
    return response.data.results;
  }

  async getSeasonDetails(tvId: number, seasonNumber: number) {
    const response = await this.client.get<TMDBSeasonDetails>(
      `/tv/${tvId}/season/${seasonNumber}`,
      {
        params: {
          append_to_response: 'images,videos,credits',
          include_image_language: 'en,hi,null',
        },
      }
    );
    return response.data;
  }

  async getEpisodeDetails(tvId: number, seasonNumber: number, episodeNumber: number) {
    const response = await this.client.get<TMDBEpisodeDetails>(
      `/tv/${tvId}/season/${seasonNumber}/episode/${episodeNumber}`,
      {
        params: {
          append_to_response: 'images,videos,credits',
          include_image_language: 'en,null',
        },
      }
    );
    return response.data;
  }

  async getCollectionDetails(collectionId: number) {
    const [detailsRes, imagesRes] = await Promise.all([
      this.client.get<TMDBCollection>(`/collection/${collectionId}`),
      this.client
        .get<{ backdrops: TMDBImageAsset[]; posters: TMDBImageAsset[] }>(
          `/collection/${collectionId}/images`,
          { params: { include_image_language: 'en,hi,null' } }
        )
        .catch(() => ({ data: { backdrops: [], posters: [] } })),
    ]);

    return {
      ...detailsRes.data,
      images: imagesRes.data,
    } as TMDBCollection;
  }

  async getPersonDetails(personId: number) {
    const response = await this.client.get<TMDBPerson>(`/person/${personId}`, {
      params: { append_to_response: 'combined_credits,external_ids,images,tagged_images' },
    });
    return response.data;
  }

  getImageUrl(path: string | null, size: 'w500' | 'w342' | 'original' = 'w500') {
    if (!path) return null;
    return `${TMDB_IMAGE_BASE}/${size}${path}`;
  }
}

export { TMDBClient };
export type {
  TMDBMovie,
  TMDBTVShow,
  TMDBPerson,
  TMDBPersonSummary,
  TMDBPersonCredit,
  TMDBPersonExternalIds,
  TMDBPersonImage,
  TMDBTaggedImage,
  TMDBImageAsset,
  TMDBVideo,
  TMDBCastMember,
  TMDBCrewMember,
  TMDBWatchProvider,
  TMDBWatchProviderRegion,
  TMDBReview,
  TMDBProductionCompany,
  TMDBNetwork,
  TMDBSeasonSummary,
  TMDBSeasonDetails,
  TMDBEpisodeSummary,
  TMDBEpisodeDetails,
  TMDBCollection,
  TMDBExternalIds,
};
