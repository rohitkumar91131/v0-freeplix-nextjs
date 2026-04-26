import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_rating_bar/flutter_rating_bar.dart';
import 'package:flutter_freeplix/services/tmdb_service.dart';
import 'package:flutter_freeplix/services/storage_service.dart';
import 'package:flutter_freeplix/services/ai_service.dart';
import 'package:url_launcher/url_launcher.dart';

class DetailsPage extends StatefulWidget {
  final int movieId;

  const DetailsPage({Key? key, required this.movieId}) : super(key: key);

  @override
  State<DetailsPage> createState() => _DetailsPageState();
}

class _DetailsPageState extends State<DetailsPage> {
  final TMDBService _tmdbService = TMDBService();
  final AIService _aiService = AIService();

  Map<String, dynamic>? _movie;
  String? _aiRecommendation;
  bool _isLoading = true;
  bool _isFavorite = false;
  bool _isLoadingAI = false;

  @override
  void initState() {
    super.initState();
    _loadMovieDetails();
    _checkFavorite();
  }

  Future<void> _loadMovieDetails() async {
    try {
      final data = await _tmdbService.getMovieDetails(widget.movieId);
      setState(() {
        _movie = data;
        _isLoading = false;
      });
      
      // Add to watch history
      StorageService.addToHistory(
        widget.movieId,
        data['title'] ?? 'Unknown',
        data['poster_path'],
      );

      print('[v0] Loaded movie details: ${data['title']}');
    } catch (e) {
      print('[v0] Error loading movie details: $e');
      setState(() => _isLoading = false);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error loading details: $e')),
        );
      }
    }
  }

  void _checkFavorite() {
    setState(() {
      _isFavorite = StorageService.isFavorite(widget.movieId);
    });
  }

  void _toggleFavorite() {
    if (_isFavorite) {
      StorageService.removeFavorite(widget.movieId);
      print('[v0] Removed from favorites');
    } else {
      StorageService.addFavorite(widget.movieId);
      print('[v0] Added to favorites');
    }
    setState(() => _isFavorite = !_isFavorite);
  }

  Future<void> _loadAIRecommendation() async {
    setState(() => _isLoadingAI = true);
    try {
      final favorites = StorageService.favorites;
      final recommendation = await _aiService.getMovieRecommendation(
        [_movie?['title'] ?? 'Unknown'],
        null,
      );
      setState(() {
        _aiRecommendation = recommendation;
        _isLoadingAI = false;
      });
      print('[v0] AI Recommendation loaded');
    } catch (e) {
      print('[v0] Error getting AI recommendation: $e');
      setState(() => _isLoadingAI = false);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error loading recommendation: $e')),
        );
      }
    }
  }

  Future<void> _playTrailer() async {
    try {
      final videos = _movie?['videos']?['results'] as List?;
      if (videos != null && videos.isNotEmpty) {
        final trailer = videos.firstWhere(
          (v) => v['type'] == 'Trailer' && v['site'] == 'YouTube',
          orElse: () => videos.first,
        );

        final url =
            'https://www.youtube.com/watch?v=${trailer['key']}';
        if (await canLaunchUrl(Uri.parse(url))) {
          await launchUrl(Uri.parse(url));
          print('[v0] Playing trailer');
        }
      } else {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('No trailer available')),
          );
        }
      }
    } catch (e) {
      print('[v0] Error playing trailer: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error: $e')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : _movie == null
              ? const Center(child: Text('Failed to load movie'))
              : CustomScrollView(
                  slivers: [
                    SliverAppBar(
                      expandedHeight: 300,
                      pinned: true,
                      flexibleSpace: FlexibleSpaceBar(
                        background: CachedNetworkImage(
                          imageUrl: _tmdbService
                              .getImageUrl(_movie?['backdrop_path']),
                          fit: BoxFit.cover,
                        ),
                      ),
                    ),
                    SliverToBoxAdapter(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(12),
                                  child: CachedNetworkImage(
                                    imageUrl: _tmdbService
                                        .getImageUrl(_movie?['poster_path']),
                                    width: 120,
                                    height: 180,
                                    fit: BoxFit.cover,
                                  ),
                                ),
                                const SizedBox(width: 16),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        _movie?['title'] ?? 'Unknown',
                                        style: Theme.of(context)
                                            .textTheme
                                            .headlineLarge,
                                      ),
                                      const SizedBox(height: 8),
                                      RatingBarIndicator(
                                        rating:
                                            (_movie?['vote_average'] ?? 0) /
                                                2,
                                        itemBuilder: (context, index) =>
                                            const Icon(
                                          Icons.star,
                                          color: Colors.amber,
                                        ),
                                        itemCount: 5,
                                        itemSize: 20,
                                      ),
                                      const SizedBox(height: 8),
                                      Text(
                                        'Rating: ${_movie?['vote_average']?.toStringAsFixed(1)}/10',
                                        style: Theme.of(context)
                                            .textTheme
                                            .bodyMedium,
                                      ),
                                    ],
                                  ),
                                ),
                                IconButton(
                                  icon: Icon(
                                    _isFavorite
                                        ? Icons.favorite
                                        : Icons.favorite_border,
                                    color: Colors.red,
                                    size: 28,
                                  ),
                                  onPressed: _toggleFavorite,
                                ),
                              ],
                            ),
                            const SizedBox(height: 24),
                            Text(
                              'Overview',
                              style: Theme.of(context).textTheme.headlineSmall,
                            ),
                            const SizedBox(height: 8),
                            Text(
                              _movie?['overview'] ??
                                  'No overview available',
                              style: Theme.of(context).textTheme.bodyMedium,
                            ),
                            const SizedBox(height: 24),
                            SizedBox(
                              width: double.infinity,
                              child: ElevatedButton.icon(
                                onPressed: _playTrailer,
                                icon: const Icon(Icons.play_arrow),
                                label: const Text('Watch Trailer'),
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: Theme.of(context).primaryColor,
                                  foregroundColor: Colors.white,
                                  padding: const EdgeInsets.symmetric(vertical: 12),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(height: 16),
                            SizedBox(
                              width: double.infinity,
                              child: ElevatedButton(
                                onPressed: _isLoadingAI ? null : _loadAIRecommendation,
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: Theme.of(context).primaryColor.withOpacity(0.8),
                                  foregroundColor: Colors.white,
                                  padding: const EdgeInsets.symmetric(vertical: 12),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                                child: _isLoadingAI
                                    ? const SizedBox(
                                        height: 20,
                                        width: 20,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                          valueColor: AlwaysStoppedAnimation<Color>(
                                            Colors.white,
                                          ),
                                        ),
                                      )
                                    : const Text('Get AI Recommendation'),
                              ),
                            ),
                            if (_aiRecommendation != null)
                              Padding(
                                padding: const EdgeInsets.only(top: 16),
                                child: Container(
                                  padding: const EdgeInsets.all(12),
                                  decoration: BoxDecoration(
                                    color: Colors.blue.withAlpha(20),
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        'AI Recommendation',
                                        style: Theme.of(context)
                                            .textTheme
                                            .labelLarge,
                                      ),
                                      const SizedBox(height: 8),
                                      Text(
                                        _aiRecommendation ?? '',
                                        style: Theme.of(context)
                                            .textTheme
                                            .bodySmall,
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
    );
  }
}
