import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_freeplix/services/tmdb_service.dart';
import 'package:flutter_freeplix/pages/details_page.dart';

class SearchPage extends StatefulWidget {
  const SearchPage({Key? key}) : super(key: key);

  @override
  State<SearchPage> createState() => _SearchPageState();
}

class _SearchPageState extends State<SearchPage> {
  final TMDBService _tmdbService = TMDBService();
  final TextEditingController _searchController = TextEditingController();
  final ScrollController _scrollController = ScrollController();

  List<dynamic> _searchResults = [];
  List<dynamic> _genres = [];
  int? _selectedGenre;
  bool _isLoading = false;
  int _currentPage = 1;
  String _currentQuery = '';
  bool _isLoadingMore = false;

  @override
  void initState() {
    super.initState();
    _loadGenres();
    _scrollController.addListener(_onScroll);
  }

  void _onScroll() {
    if (_scrollController.position.pixels ==
        _scrollController.position.maxScrollExtent) {
      if (_currentQuery.isNotEmpty) {
        _loadMoreResults();
      }
    }
  }

  Future<void> _loadGenres() async {
    try {
      final data = await _tmdbService.getGenres();
      setState(() => _genres = data['genres'] ?? []);
      print('[v0] Loaded ${_genres.length} genres');
    } catch (e) {
      print('[v0] Error loading genres: $e');
    }
  }

  Future<void> _search(String query) async {
    if (query.isEmpty) {
      setState(() => _searchResults = []);
      return;
    }

    _currentQuery = query;
    _currentPage = 1;
    setState(() => _isLoading = true);

    try {
      final data = await _tmdbService.searchMovies(query);
      setState(() {
        _searchResults = data['results'] ?? [];
        _isLoading = false;
      });
      print('[v0] Found ${_searchResults.length} results for: $query');
    } catch (e) {
      print('[v0] Error searching: $e');
      setState(() => _isLoading = false);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error searching: $e')),
        );
      }
    }
  }

  Future<void> _loadMoreResults() async {
    if (_isLoadingMore) return;

    setState(() => _isLoadingMore = true);
    try {
      _currentPage++;
      final data = await _tmdbService.searchMovies(
        _currentQuery,
        page: _currentPage,
      );
      setState(() {
        _searchResults.addAll(data['results'] ?? []);
        _isLoadingMore = false;
      });
      print('[v0] Loaded more search results. Total: ${_searchResults.length}');
    } catch (e) {
      print('[v0] Error loading more results: $e');
      setState(() => _isLoadingMore = false);
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isDarkMode = Theme.of(context).brightness == Brightness.dark;
    
    return Scaffold(
      appBar: AppBar(
        title: const Text('Search'),
        elevation: 0,
        backgroundColor: isDarkMode ? const Color(0xFF1E293B) : const Color(0xFFFAFAFA),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(16),
            child: TextField(
              controller: _searchController,
              decoration: InputDecoration(
                hintText: 'Search movies...',
                prefixIcon: Icon(Icons.search, color: Theme.of(context).primaryColor),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(
                    color: Theme.of(context).primaryColor.withOpacity(0.3),
                  ),
                ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(
                    color: Theme.of(context).primaryColor.withOpacity(0.2),
                  ),
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(
                    color: Theme.of(context).primaryColor,
                    width: 2,
                  ),
                ),
                filled: true,
                fillColor: Theme.of(context).brightness == Brightness.dark
                    ? const Color(0xFF1E293B)
                    : const Color(0xFFF3F4F6),
                suffixIcon: _searchController.text.isNotEmpty
                    ? IconButton(
                        icon: const Icon(Icons.clear),
                        onPressed: () {
                          _searchController.clear();
                          setState(() => _searchResults = []);
                        },
                      )
                    : null,
              ),
              onChanged: (value) {
                setState(() {});
                if (value.isNotEmpty) {
                  _search(value);
                }
              },
            ),
          ),
          if (_genres.isNotEmpty)
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Row(
                children: _genres.map((genre) {
                  final isSelected = _selectedGenre == genre['id'];
                  return Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: FilterChip(
                      label: Text(genre['name'] ?? 'Unknown'),
                      selected: isSelected,
                      onSelected: (selected) {
                        setState(() {
                          _selectedGenre = selected ? genre['id'] : null;
                        });
                      },
                    ),
                  );
                }).toList(),
              ),
            ),
          Expanded(
            child: _isLoading
                ? const Center(child: CircularProgressIndicator())
                : _searchResults.isEmpty && _searchController.text.isNotEmpty
                    ? const Center(
                        child: Text('No results found'),
                      )
                    : ListView.builder(
                        controller: _scrollController,
                        itemCount: _searchResults.length +
                            (_isLoadingMore ? 1 : 0),
                        itemBuilder: (context, index) {
                          if (index == _searchResults.length) {
                            return const Padding(
                              padding: EdgeInsets.all(16.0),
                              child: CircularProgressIndicator(),
                            );
                          }

                          final movie = _searchResults[index];
                          return ListTile(
                            leading: ClipRRect(
                              borderRadius: BorderRadius.circular(8),
                              child: CachedNetworkImage(
                                imageUrl: _tmdbService
                                    .getImageUrl(movie['poster_path']),
                                width: 50,
                                height: 75,
                                fit: BoxFit.cover,
                                placeholder: (context, url) => Container(
                                  color: Colors.grey[300],
                                ),
                                errorWidget: (context, url, error) =>
                                    Container(
                                  color: Colors.grey[300],
                                  child: const Icon(Icons.error),
                                ),
                              ),
                            ),
                            title: Text(movie['title'] ?? 'Unknown'),
                            subtitle: Text(
                              'Rating: ${movie['vote_average']?.toStringAsFixed(1)}',
                            ),
                            trailing: const Icon(Icons.arrow_forward_ios),
                            onTap: () {
                              Get.to(
                                () => DetailsPage(movieId: movie['id']),
                              );
                            },
                          );
                        },
                      ),
          ),
        ],
      ),
    );
  }
}
