# Freeplix Flutter App

A beautiful, feature-rich Flutter application for discovering movies and TV shows with AI-powered recommendations, built as a cross-platform mobile app version of Freeplix.

![Flutter](https://img.shields.io/badge/Flutter-3.0+-blue)
![Dart](https://img.shields.io/badge/Dart-3.0+-blue)
![License](https://img.shields.io/badge/License-MIT-green)

## Features

### 🎬 Core Features
- **Trending Movies**: Browse the latest trending movies with infinite scroll
- **Advanced Search**: Search movies with genre filters and pagination
- **Movie Details**: View comprehensive movie information including:
  - Poster and backdrop images
  - Cast and crew information
  - Rating and reviews
  - Movie trailers (YouTube integration)
  - Overview and synopsis

### ❤️ Personal Library
- **Favorites Management**: Save your favorite movies for quick access
- **Watch History**: Automatic tracking of viewed movies with timestamps
- **Data Persistence**: Local storage using GetStorage for offline access

### 🤖 AI Features
- **AI Recommendations**: Get personalized movie recommendations powered by Google Generative AI
- **Smart Analysis**: AI-powered insights about movies you're watching
- **Context-Aware Suggestions**: Recommendations based on your favorites and viewing habits

### 🎨 Customization
- **Dark/Light Theme**: Toggle between dark and light themes with persistent storage
- **Material Design 3**: Modern UI with Material Design 3 components
- **Responsive Layout**: Optimized for all device sizes

### ⚙️ Additional Features
- **Instant Search**: Real-time search with autocomplete
- **Caching**: Efficient image caching for faster loading
- **Error Handling**: Robust error handling with user-friendly messages
- **Navigation**: Smooth navigation between screens

## Project Structure

```
flutter_freeplix/
├── lib/
│   ├── main.dart                 # App entry point
│   ├── pages/
│   │   ├── home_page.dart       # Trending movies & top rated
│   │   ├── search_page.dart     # Search with filters
│   │   ├── details_page.dart    # Movie details & player
│   │   ├── favorites_page.dart  # Favorites & watch history
│   │   └── settings_page.dart   # App settings & theme
│   ├── services/
│   │   ├── tmdb_service.dart    # TMDB API integration
│   │   ├── theme_service.dart   # Theme management
│   │   ├── storage_service.dart # Local data storage
│   │   └── ai_service.dart      # Google AI integration
│   └── widgets/
│       └── movie_card.dart      # Reusable movie card widget
├── android/                      # Android platform code
├── ios/                          # iOS platform code
├── pubspec.yaml                 # Dependencies & configuration
├── analysis_options.yaml        # Lint rules
└── build_and_run.sh            # Build script
```

## Installation & Setup

### Prerequisites
- Flutter 3.0+ ([Install Flutter](https://flutter.dev/docs/get-started/install))
- Dart 3.0+ (included with Flutter)
- Android Studio or Xcode (for device emulation)
- API Keys (see below)

### API Keys Required

#### 1. TMDB API Key
1. Create an account at [TMDB](https://www.themoviedb.org/)
2. Go to Settings > API > Create API key
3. Copy your API key and replace `YOUR_TMDB_API_KEY` in:
   - `lib/services/tmdb_service.dart` (line 7)

#### 2. Google Generative AI API Key (for AI recommendations)
1. Go to [Google AI Studio](https://makersuite.google.com/app/apikey)
2. Click "Create API Key"
3. Copy the key and replace `YOUR_GOOGLE_AI_API_KEY` in:
   - `lib/services/ai_service.dart` (line 6)

### Step-by-Step Setup

**1. Clone the repository:**
```bash
cd flutter_freeplix
```

**2. Install dependencies:**
```bash
flutter pub get
```

**3. Add API Keys:**
- Open `lib/services/tmdb_service.dart`
- Replace `YOUR_TMDB_API_KEY` with your TMDB API key
- Open `lib/services/ai_service.dart`
- Replace `YOUR_GOOGLE_AI_API_KEY` with your Google API key

**4. Run the app:**

**For Development (Hot Reload):**
```bash
flutter run
```

**For Production Build:**
```bash
# Android APK
flutter build apk --release

# Android App Bundle (for Google Play)
flutter build appbundle --release

# iOS
flutter build ios --release
```

## Build Instructions

### Quick Build (One Command)

We provide a convenient build script that handles everything:

**Linux/macOS:**
```bash
chmod +x build_and_run.sh
./build_and_run.sh
```

**Windows:**
```bash
.\build_and_run.bat
```

### Manual Build Steps

**Android:**
```bash
# Debug APK
flutter build apk --debug

# Release APK
flutter build apk --release

# App Bundle (for Play Store)
flutter build appbundle --release
```

**iOS:**
```bash
# Debug
flutter build ios --debug

# Release
flutter build ios --release
```

**Web (if enabled):**
```bash
flutter build web --release
```

## Features in Detail

### 1. Home Page
- **Trending Section**: Horizontal scrollable list of trending movies
- **Top Rated Section**: List of highest-rated movies
- **Infinite Scroll**: Load more movies as you scroll down
- **Movie Card**: Shows poster, rating, and release year

### 2. Search Page
- **Real-Time Search**: Search as you type
- **Genre Filters**: Filter movies by genre
- **Pagination**: Load more results
- **Clear Search**: Quick clear button

### 3. Movie Details
- **Full Information**: Title, rating, overview, runtime
- **Images**: Backdrop and poster with caching
- **Cast & Crew**: View credits information
- **Trailer**: Play movie trailer on YouTube
- **Favorites**: Add/remove from favorites
- **AI Analysis**: Get AI-powered recommendations
- **Share**: Share movie information

### 4. Favorites & History
- **Tab View**: Switch between favorites and watch history
- **Quick Access**: Tap to view details
- **Removal**: Delete items with popup menu
- **Persistence**: Data saved locally
- **Statistics**: Count of items in each section

### 5. Settings
- **Theme Toggle**: Dark/Light mode
- **Clear History**: Remove watch history
- **Clear Data**: Remove all favorites and history
- **About**: App version and source information
- **Licenses**: View open source licenses

## Testing

### Unit Tests (Coming Soon)
```bash
flutter test
```

### Widget Tests
```bash
flutter test test/
```

### Integration Tests
```bash
flutter drive --target=test_driver/app.dart
```

### Manual Testing Checklist
- [ ] Home page loads correctly
- [ ] Search works with queries and filters
- [ ] Movie details display all information
- [ ] Trailer playback works
- [ ] Favorites add/remove functionality
- [ ] Watch history tracking works
- [ ] Theme toggle persists
- [ ] Offline mode works with cached data
- [ ] Error handling for no internet
- [ ] AI recommendations generate correctly

## Dependencies

### State Management
- **get: ^4.6.5** - GetX for state management and navigation

### HTTP & API
- **dio: ^5.3.1** - HTTP client for API calls

### Local Storage
- **get_storage: ^2.1.1** - Easy local data persistence
- **flutter_secure_storage: ^9.0.0** - Secure credential storage

### UI & Visuals
- **cached_network_image: ^3.3.0** - Image caching
- **shimmer: ^3.0.0** - Loading shimmer effect
- **flutter_rating_bar: ^4.0.1** - Rating display

### AI Integration
- **google_generative_ai: ^0.4.2** - Gemini AI

### Utilities
- **intl: ^0.19.0** - Internationalization
- **connectivity_plus: ^5.0.0** - Network connectivity check
- **share_plus: ^7.0.2** - Share functionality
- **url_launcher: ^6.1.14** - Open URLs and trailers

## Performance Optimization

### Image Optimization
- Cached network images prevent redundant downloads
- Different image sizes for different screen sizes
- Placeholder and error handling

### Data Management
- Pagination for efficient data loading
- Only visible items are rendered (ListView.builder)
- Local caching reduces API calls

### Code Optimization
- GetX for lightweight state management
- Lazy loading of screens
- Resource cleanup in dispose methods

## Error Handling

The app includes comprehensive error handling:
- **Network Errors**: User-friendly messages for connection issues
- **API Errors**: Graceful fallbacks for API failures
- **Data Errors**: Validation and error states
- **Debug Logs**: [v0] prefixed logs for debugging

Example error handling:
```dart
try {
  final data = await _tmdbService.getTrendingMovies();
  // Process data
} catch (e) {
  print('[v0] Error: $e');
  // Show error to user
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(content: Text('Error: $e')),
  );
}
```

## Debugging

### Enable Debug Logs
The app uses `[v0]` prefixed console logs for debugging:
```dart
print('[v0] Movie loaded: ${movie['title']}');
```

### Debug Mode
```bash
# Run with verbose logging
flutter run -v
```

### Device Testing
```bash
# List connected devices
flutter devices

# Run on specific device
flutter run -d <device-id>
```

## Known Issues & Troubleshooting

### Issue: "API Key not set" error
**Solution**: Make sure you've replaced the placeholder API keys with actual keys from TMDB and Google AI Studio.

### Issue: Images not loading
**Solution**: Check internet connection. The app caches images, so they should load on subsequent visits.

### Issue: Slow performance on first load
**Solution**: Initial TMDB API call takes time. Subsequent loads are cached.

### Issue: Dark mode not persisting
**Solution**: Ensure `GetStorage` is initialized properly in `main.dart`.

## Future Enhancements

- [ ] User authentication and cloud sync
- [ ] User reviews and ratings
- [ ] Movie recommendations based on ratings
- [ ] Genre-specific recommendations
- [ ] Social sharing features
- [ ] Download for offline viewing
- [ ] TV series support
- [ ] Multi-language support
- [ ] Push notifications for new releases
- [ ] Integration with streaming services

## Contributing

We welcome contributions! Please follow these steps:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For issues and questions:
1. Check the [Troubleshooting](#known-issues--troubleshooting) section
2. Review API documentation at [TMDB API Docs](https://developers.themoviedb.org/3)
3. Check [Flutter Documentation](https://flutter.dev/docs)
4. Open an issue on GitHub

## Acknowledgments

- [TMDB](https://www.themoviedb.org/) for the movie database API
- [Google AI](https://ai.google.dev/) for Generative AI capabilities
- [Flutter Community](https://flutter.dev/community) for amazing packages
- Original Freeplix NextJS team for the concept

## Contact

For questions or support, please reach out through:
- GitHub Issues
- Email: support@freeplix.app
- Twitter: [@freeplix](https://twitter.com/freeplix)

---

**Happy coding! 🚀 Build amazing things with Freeplix Flutter!**
