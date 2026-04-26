import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_freeplix/services/tmdb_service.dart';
import 'package:flutter_freeplix/services/storage_service.dart';
import 'package:flutter_freeplix/pages/details_page.dart';

class FavoritesPage extends StatefulWidget {
  const FavoritesPage({Key? key}) : super(key: key);

  @override
  State<FavoritesPage> createState() => _FavoritesPageState();
}

class _FavoritesPageState extends State<FavoritesPage> {
  final TMDBService _tmdbService = TMDBService();

  List<Map<String, dynamic>> _favoriteMovies = [];
  List<Map<String, dynamic>> _watchHistory = [];
  bool _isLoading = true;
  int _selectedTab = 0; // 0 for favorites, 1 for history

  @override
  void initState() {
    super.initState();
    _loadFavorites();
  }

  Future<void> _loadFavorites() async {
    setState(() => _isLoading = true);
    try {
      final favoriteIds = StorageService.favorites;
      final List<Map<String, dynamic>> movies = [];

      for (int id in favoriteIds) {
        try {
          final data = await _tmdbService.getMovieDetails(id);
          movies.add({
            'id': data['id'],
            'title': data['title'],
            'poster_path': data['poster_path'],
            'vote_average': data['vote_average'],
            'overview': data['overview'],
          });
        } catch (e) {
          print('[v0] Error loading favorite movie $id: $e');
        }
      }

      final history = StorageService.watchHistory;

      setState(() {
        _favoriteMovies = movies;
        _watchHistory = history.cast<Map<String, dynamic>>();
        _isLoading = false;
      });

      print('[v0] Loaded ${_favoriteMovies.length} favorites');
      print('[v0] Loaded ${_watchHistory.length} history items');
    } catch (e) {
      print('[v0] Error loading favorites: $e');
      setState(() => _isLoading = false);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error loading favorites: $e')),
        );
      }
    }
  }

  void _removeFavorite(int movieId) {
    StorageService.removeFavorite(movieId);
    setState(() {
      _favoriteMovies.removeWhere((movie) => movie['id'] == movieId);
    });
    print('[v0] Removed favorite: $movieId');
  }

  @override
  Widget build(BuildContext context) {
    final isDarkMode = Theme.of(context).brightness == Brightness.dark;
    
    return Scaffold(
      appBar: AppBar(
        title: const Text('Library'),
        elevation: 0,
        backgroundColor: isDarkMode ? const Color(0xFF1E293B) : const Color(0xFFFAFAFA),
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : Column(
              children: [
                // Tab selector with premium styling
                Container(
                  margin: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: isDarkMode ? const Color(0xFF1E293B) : const Color(0xFFF3F4F6),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: GestureDetector(
                          onTap: () => setState(() => _selectedTab = 0),
                          child: Container(
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            decoration: BoxDecoration(
                              color: _selectedTab == 0
                                  ? Theme.of(context).primaryColor
                                  : Colors.transparent,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Center(
                              child: Text(
                                'Favorites (${_favoriteMovies.length})',
                                style: TextStyle(
                                  color: _selectedTab == 0
                                      ? Colors.white
                                      : Theme.of(context).textTheme.bodyMedium?.color,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                      Expanded(
                        child: GestureDetector(
                          onTap: () => setState(() => _selectedTab = 1),
                          child: Container(
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            decoration: BoxDecoration(
                              color: _selectedTab == 1
                                  ? Theme.of(context).primaryColor
                                  : Colors.transparent,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Center(
                              child: Text(
                                'History (${_watchHistory.length})',
                                style: TextStyle(
                                  color: _selectedTab == 1
                                      ? Colors.white
                                      : Theme.of(context).textTheme.bodyMedium?.color,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                Expanded(
                  child: _selectedTab == 0
                      ? _buildFavoritesView()
                      : _buildHistoryView(),
                ),
              ],
            ),
    );
  }

  Widget _buildFavoritesView() {
    if (_favoriteMovies.isEmpty) {
      return const Center(
        child: Text('No favorites yet. Start adding some!'),
      );
    }

    return ListView.builder(
      itemCount: _favoriteMovies.length,
      itemBuilder: (context, index) {
        final movie = _favoriteMovies[index];
        return ListTile(
          leading: ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: CachedNetworkImage(
              imageUrl: _tmdbService.getImageUrl(movie['poster_path']),
              width: 50,
              height: 75,
              fit: BoxFit.cover,
              placeholder: (context, url) => Container(
                color: Colors.grey[300],
              ),
            ),
          ),
          title: Text(movie['title'] ?? 'Unknown'),
          subtitle: Text(
            'Rating: ${movie['vote_average']?.toStringAsFixed(1)}',
          ),
          trailing: PopupMenuButton(
            itemBuilder: (context) => [
              PopupMenuItem(
                onTap: () {
                  Get.to(() => DetailsPage(movieId: movie['id']));
                },
                child: const Row(
                  children: [
                    Icon(Icons.info),
                    SizedBox(width: 8),
                    Text('Details'),
                  ],
                ),
              ),
              PopupMenuItem(
                onTap: () {
                  _removeFavorite(movie['id']);
                },
                child: const Row(
                  children: [
                    Icon(Icons.delete, color: Colors.red),
                    SizedBox(width: 8),
                    Text('Remove'),
                  ],
                ),
              ),
            ],
          ),
          onTap: () {
            Get.to(() => DetailsPage(movieId: movie['id']));
          },
        );
      },
    );
  }

  Widget _buildHistoryView() {
    if (_watchHistory.isEmpty) {
      return const Center(
        child: Text('No watch history yet'),
      );
    }

    return ListView.builder(
      itemCount: _watchHistory.length,
      itemBuilder: (context, index) {
        final item = _watchHistory[index];
        return ListTile(
          leading: ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: item['poster'] != null
                ? CachedNetworkImage(
                    imageUrl: _tmdbService.getImageUrl(item['poster']),
                    width: 50,
                    height: 75,
                    fit: BoxFit.cover,
                  )
                : Container(
                    width: 50,
                    height: 75,
                    color: Colors.grey[300],
                    child: const Icon(Icons.movie),
                  ),
          ),
          title: Text(item['title'] ?? 'Unknown'),
          subtitle: Text(
            'Watched: ${_formatDate(item['watchedAt'])}',
          ),
          trailing: const Icon(Icons.arrow_forward_ios),
          onTap: () {
            Get.to(() => DetailsPage(movieId: item['id']));
          },
        );
      },
    );
  }

  String _formatDate(String? dateStr) {
    if (dateStr == null) return '';
    try {
      final date = DateTime.parse(dateStr);
      final now = DateTime.now();
      final diff = now.difference(date);

      if (diff.inDays == 0) {
        return 'Today';
      } else if (diff.inDays == 1) {
        return 'Yesterday';
      } else if (diff.inDays < 7) {
        return '${diff.inDays} days ago';
      } else if (diff.inDays < 30) {
        final weeks = (diff.inDays / 7).floor();
        return '$weeks weeks ago';
      } else {
        final months = (diff.inDays / 30).floor();
        return '$months months ago';
      }
    } catch (e) {
      return '';
    }
  }
}
