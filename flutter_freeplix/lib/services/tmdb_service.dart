import 'package:dio/dio.dart';

class TMDBService {
  static const String _baseUrl = 'https://api.themoviedb.org/3';
  static const String _apiKey = 'YOUR_TMDB_API_KEY'; // Replace with actual key
  static const String _imageBaseUrl = 'https://image.tmdb.org/t/p';

  late Dio _dio;

  TMDBService() {
    _dio = Dio(
      BaseOptions(
        baseUrl: _baseUrl,
        connectTimeout: const Duration(seconds: 10),
        receiveTimeout: const Duration(seconds: 10),
        queryParameters: {'api_key': _apiKey},
      ),
    );
  }

  Future<Map<String, dynamic>> getTrendingMovies({int page = 1}) async {
    try {
      final response = await _dio.get(
        '/trending/movie/week',
        queryParameters: {'page': page},
      );
      return response.data;
    } catch (e) {
      print('[v0] Error fetching trending movies: $e');
      rethrow;
    }
  }

  Future<Map<String, dynamic>> searchMovies(String query, {int page = 1}) async {
    try {
      final response = await _dio.get(
        '/search/movie',
        queryParameters: {
          'query': query,
          'page': page,
        },
      );
      return response.data;
    } catch (e) {
      print('[v0] Error searching movies: $e');
      rethrow;
    }
  }

  Future<Map<String, dynamic>> getMovieDetails(int movieId) async {
    try {
      final response = await _dio.get(
        '/movie/$movieId',
        queryParameters: {'append_to_response': 'credits,videos'},
      );
      return response.data;
    } catch (e) {
      print('[v0] Error fetching movie details: $e');
      rethrow;
    }
  }

  Future<Map<String, dynamic>> getGenres() async {
    try {
      final response = await _dio.get('/genre/movie/list');
      return response.data;
    } catch (e) {
      print('[v0] Error fetching genres: $e');
      rethrow;
    }
  }

  Future<Map<String, dynamic>> getMoviesByGenre(int genreId, {int page = 1}) async {
    try {
      final response = await _dio.get(
        '/discover/movie',
        queryParameters: {
          'with_genres': genreId,
          'page': page,
        },
      );
      return response.data;
    } catch (e) {
      print('[v0] Error fetching movies by genre: $e');
      rethrow;
    }
  }

  String getImageUrl(String? path, {String size = 'w500'}) {
    if (path == null) return '';
    return '$_imageBaseUrl/$size$path';
  }

  Future<Map<String, dynamic>> getTopRatedMovies({int page = 1}) async {
    try {
      final response = await _dio.get(
        '/movie/top_rated',
        queryParameters: {'page': page},
      );
      return response.data;
    } catch (e) {
      print('[v0] Error fetching top rated movies: $e');
      rethrow;
    }
  }
}
