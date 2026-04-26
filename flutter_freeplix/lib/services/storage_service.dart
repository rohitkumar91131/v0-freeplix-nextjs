import 'package:get_storage/get_storage.dart';

class StorageService {
  static final _box = GetStorage();

  static const String _favoritesKey = 'favorites';
  static const String _historyKey = 'watch_history';
  static const String _settingsKey = 'settings';

  // Favorites
  static List<int> get favorites {
    final list = _box.read<List>(_favoritesKey) ?? [];
    return list.cast<int>();
  }

  static void addFavorite(int movieId) {
    final fav = favorites;
    if (!fav.contains(movieId)) {
      fav.add(movieId);
      _box.write(_favoritesKey, fav);
      print('[v0] Added favorite: $movieId');
    }
  }

  static void removeFavorite(int movieId) {
    final fav = favorites;
    fav.remove(movieId);
    _box.write(_favoritesKey, fav);
    print('[v0] Removed favorite: $movieId');
  }

  static bool isFavorite(int movieId) => favorites.contains(movieId);

  // Watch History
  static List<Map<String, dynamic>> get watchHistory {
    final list = _box.read<List>(_historyKey) ?? [];
    return list.cast<Map<String, dynamic>>();
  }

  static void addToHistory(int movieId, String title, String? poster) {
    final history = watchHistory;
    final now = DateTime.now().toIso8601String();
    
    // Remove if exists to avoid duplicates
    history.removeWhere((item) => item['id'] == movieId);
    
    // Add to front
    history.insert(0, {
      'id': movieId,
      'title': title,
      'poster': poster,
      'watchedAt': now,
    });

    // Keep only last 50
    if (history.length > 50) {
      history.removeRange(50, history.length);
    }

    _box.write(_historyKey, history);
    print('[v0] Added to history: $movieId');
  }

  static void clearHistory() {
    _box.remove(_historyKey);
    print('[v0] Cleared watch history');
  }

  // Settings
  static Map<String, dynamic> get settings {
    return Map<String, dynamic>.from(_box.read(_settingsKey) ?? {});
  }

  static void saveSetting(String key, dynamic value) {
    final currentSettings = settings;
    currentSettings[key] = value;
    _box.write(_settingsKey, currentSettings);
    print('[v0] Saved setting: $key = $value');
  }

  static dynamic getSetting(String key, dynamic defaultValue) {
    return settings[key] ?? defaultValue;
  }

  static void clearAll() {
    _box.erase();
    print('[v0] Cleared all storage');
  }
}
