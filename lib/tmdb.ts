import axios, { AxiosInstance } from 'axios';

const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';

interface TMDBMovie {
  id: number;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  overview: string;
  release_date: string;
  vote_average: number;
  genres?: { id: number; name: string }[];
  runtime?: number;
  credits?: {
    cast: Array<{ id: number; name: string; character: string; profile_path: string | null }>;
  };
  videos?: {
    results: Array<{
      id: string;
      key: string;
      site: string;
      type: string;
      official?: boolean;
      name: string;
    }>;
  };
}

interface TMDBTVShow {
  id: number;
  name: string;
  poster_path: string | null;
  backdrop_path: string | null;
  overview: string;
  first_air_date: string;
  vote_average: number;
  genres?: { id: number; name: string }[];
  number_of_seasons?: number;
  credits?: {
    cast: Array<{ id: number; name: string; character: string; profile_path: string | null }>;
  };
  videos?: {
    results: Array<{
      id: string;
      key: string;
      site: string;
      type: string;
      official?: boolean;
      name: string;
    }>;
  };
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

  async getTrendingMovies(page = 1) {
    const response = await this.client.get<{ results: TMDBMovie[] }>('/trending/movie/week', {
      params: { page },
    });
    return response.data.results;
  }

  async getTrendingTVShows(page = 1) {
    const response = await this.client.get<{ results: TMDBTVShow[] }>('/trending/tv/week', {
      params: { page },
    });
    return response.data.results;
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

  async searchMulti(
    query: string,
    mediaType?: 'movie' | 'tv' | 'all',
    page = 1
  ) {
    if (mediaType === 'movie') {
      return { movies: await this.searchMovies(query, page), tvShows: [] };
    }
    if (mediaType === 'tv') {
      return { movies: [], tvShows: await this.searchTVShows(query, page) };
    }

    // Search all
    const [movieResults, tvResults] = await Promise.all([
      this.searchMovies(query, page),
      this.searchTVShows(query, page),
    ]);
    return { movies: movieResults, tvShows: tvResults };
  }

  async getMovieDetails(movieId: number) {
    const response = await this.client.get<TMDBMovie>(`/movie/${movieId}`, {
      params: { append_to_response: 'credits,videos' },
    });
    return response.data;
  }

  async getMovieRecommendations(movieId: number, page = 1) {
    const response = await this.client.get<{ results: TMDBMovie[] }>(
      `/movie/${movieId}/recommendations`,
      {
        params: { page },
      }
    );
    return response.data.results;
  }

  async getTVShowDetails(tvId: number) {
    const response = await this.client.get<TMDBTVShow>(`/tv/${tvId}`, {
      params: { append_to_response: 'credits,videos' },
    });
    return response.data;
  }

  async getTVRecommendations(tvId: number, page = 1) {
    const response = await this.client.get<{ results: TMDBTVShow[] }>(
      `/tv/${tvId}/recommendations`,
      {
        params: { page },
      }
    );
    return response.data.results;
  }

  async getSeasonDetails(tvId: number, seasonNumber: number) {
    const response = await this.client.get(`/tv/${tvId}/season/${seasonNumber}`);
    return response.data;
  }

  async getEpisodeDetails(tvId: number, seasonNumber: number, episodeNumber: number) {
    const response = await this.client.get(
      `/tv/${tvId}/season/${seasonNumber}/episode/${episodeNumber}`
    );
    return response.data;
  }

  getImageUrl(path: string | null, size: 'w500' | 'w342' | 'original' = 'w500') {
    if (!path) return null;
    return `${TMDB_IMAGE_BASE}/${size}${path}`;
  }
}

export { TMDBClient };
export type { TMDBMovie, TMDBTVShow };
