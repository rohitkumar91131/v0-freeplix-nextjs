import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:shimmer/shimmer.dart';
import 'package:flutter_freeplix/services/tmdb_service.dart';
import 'package:flutter_freeplix/pages/details_page.dart';
import 'package:flutter_freeplix/widgets/movie_card.dart';

class HomePage extends StatefulWidget {
  const HomePage({Key? key}) : super(key: key);

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  final TMDBService _tmdbService = TMDBService();
  final ScrollController _scrollController = ScrollController();

  List<dynamic> _movies = [];
  List<dynamic> _topRated = [];
  bool _isLoading = true;
  bool _isLoadingMore = false;
  int _currentPage = 1;

  @override
  void initState() {
    super.initState();
    _loadMovies();
    _loadTopRated();
    _scrollController.addListener(_onScroll);
  }

  void _onScroll() {
    if (_scrollController.position.pixels ==
        _scrollController.position.maxScrollExtent) {
      _loadMoreMovies();
    }
  }

  Future<void> _loadMovies() async {
    try {
      final data = await _tmdbService.getTrendingMovies();
      setState(() {
        _movies = data['results'] ?? [];
        _isLoading = false;
      });
      print('[v0] Loaded ${_movies.length} trending movies');
    } catch (e) {
      print('[v0] Error loading movies: $e');
      setState(() => _isLoading = false);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error loading movies: $e')),
        );
      }
    }
  }

  Future<void> _loadTopRated() async {
    try {
      final data = await _tmdbService.getTopRatedMovies();
      setState(() => _topRated = data['results'] ?? []);
      print('[v0] Loaded ${_topRated.length} top rated movies');
    } catch (e) {
      print('[v0] Error loading top rated: $e');
    }
  }

  Future<void> _loadMoreMovies() async {
    if (_isLoadingMore) return;
    
    setState(() => _isLoadingMore = true);
    try {
      _currentPage++;
      final data = await _tmdbService.getTrendingMovies(page: _currentPage);
      setState(() {
        _movies.addAll(data['results'] ?? []);
        _isLoadingMore = false;
      });
      print('[v0] Loaded more movies. Total: ${_movies.length}');
    } catch (e) {
      print('[v0] Error loading more movies: $e');
      setState(() => _isLoadingMore = false);
    }
  }

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Freeplix'),
        elevation: 0,
      ),
      body: _isLoading
          ? _buildLoadingShimmer()
          : SingleChildScrollView(
              controller: _scrollController,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _buildTrendingSection(),
                  const SizedBox(height: 32),
                  _buildTopRatedSection(),
                  if (_isLoadingMore)
                    const Padding(
                      padding: EdgeInsets.all(16.0),
                      child: CircularProgressIndicator(),
                    ),
                ],
              ),
            ),
    );
  }

  Widget _buildLoadingShimmer() {
    return ListView.builder(
      itemCount: 6,
      itemBuilder: (context, index) => Shimmer.fromColors(
        baseColor: Colors.grey[300]!,
        highlightColor: Colors.grey[100]!,
        child: Container(
          margin: const EdgeInsets.all(8),
          height: 150,
          color: Colors.grey[300],
        ),
      ),
    );
  }

  Widget _buildTrendingSection() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          child: Text(
            'Trending Now',
            style: Theme.of(context).textTheme.headlineLarge,
          ),
        ),
        SizedBox(
          height: 280,
          child: ListView.builder(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 8),
            itemCount: _movies.length,
            itemBuilder: (context, index) {
              final movie = _movies[index];
              return MovieCard(
                movie: movie,
                onTap: () {
                  Get.to(() => DetailsPage(movieId: movie['id']));
                },
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _buildTopRatedSection() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          child: Text(
            'Top Rated',
            style: Theme.of(context).textTheme.headlineLarge,
          ),
        ),
        ListView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          itemCount: _topRated.take(5).length,
          itemBuilder: (context, index) {
            final movie = _topRated[index];
            return ListTile(
              leading: ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: CachedNetworkImage(
                  imageUrl: _tmdbService.getImageUrl(movie['poster_path']),
                  width: 50,
                  height: 75,
                  fit: BoxFit.cover,
                ),
              ),
              title: Text(movie['title'] ?? 'Unknown'),
              subtitle: Text(
                'Rating: ${movie['vote_average']?.toStringAsFixed(1)}',
              ),
              trailing: const Icon(Icons.arrow_forward_ios),
              onTap: () {
                Get.to(() => DetailsPage(movieId: movie['id']));
              },
            );
          },
        ),
      ],
    );
  }
}
