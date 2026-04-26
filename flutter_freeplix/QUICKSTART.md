# Freeplix Flutter - Quick Start Guide

Get up and running in 5 minutes!

## ⚡ Ultra-Quick Setup (5 mins)

### 1. Prerequisites Check
```bash
# Check if Flutter is installed
flutter --version

# If not, install from: https://flutter.dev
```

### 2. Get Project Files
```bash
cd flutter_freeplix
```

### 3. Get Dependencies
```bash
flutter pub get
```

### 4. Add API Keys

**Get TMDB API Key:**
1. Go to https://www.themoviedb.org/settings/api
2. Create API key (free account required)
3. Copy your API key

**Update `lib/services/tmdb_service.dart` (line 7)**:
```dart
static const String _apiKey = 'YOUR_ACTUAL_TMDB_API_KEY';
```

### 5. Run the App
```bash
# On emulator/device
flutter run

# On web (fastest for testing)
flutter run -d chrome
```

**Done!** 🎉 The app should now be running.

---

## 🚀 Build for Deployment

### Android APK
```bash
flutter build apk --release
# Output: build/app/outputs/flutter-apk/app-release.apk
```

### iOS App
```bash
flutter build ios --release
# Need macOS and Xcode
```

### Web
```bash
flutter build web --release
# Output: build/web/
```

---

## 📱 Testing Features

### 1. Home Page
- ✅ Trending movies display
- ✅ Scroll down to load more
- ✅ Top rated section

### 2. Search
- ✅ Type movie name
- ✅ Select genre filter
- ✅ Click movie to view details

### 3. Movie Details
- ✅ See full information
- ✅ ❤️ Add to favorites
- ✅ ▶️ Watch trailer (needs YouTube)
- ✅ 🤖 Get AI recommendation (needs Google AI key)

### 4. Favorites
- ✅ View saved movies
- ✅ Remove from favorites
- ✅ Click to see details

### 5. History
- ✅ See watched movies
- ✅ See watch timestamps
- ✅ Clear history

### 6. Settings
- ✅ Toggle dark/light theme
- ✅ Clear data
- ✅ View about info

---

## 🛠️ Troubleshooting

### App won't run
```bash
# Clean and rebuild
flutter clean
flutter pub get
flutter run
```

### "API key not set" error
- Check you copied the API key to the right file
- Exact location: `lib/services/tmdb_service.dart` line 7
- No quotes around the key

### Images not loading
- Check internet connection
- Verify TMDB API key is correct
- Check app has internet permission

### Dark mode not working
- Close app completely
- Reopen app
- Go to Settings and toggle theme

---

## 📚 More Information

- **Detailed Setup**: See `SETUP_GUIDE.md`
- **Feature Details**: See `FEATURES.md`
- **Build Options**: See `README.md`
- **Troubleshooting**: Run `flutter doctor -v`

---

## 📞 Need Help?

1. Check `flutter logs` output
2. Look for `[v0]` error messages
3. Run `flutter doctor`
4. Check API key setup
5. Try `flutter clean && flutter pub get && flutter run`

---

## 🎯 Next Steps

1. ✅ Run the app
2. ✅ Test all features
3. ✅ Customize colors in `theme_service.dart`
4. ✅ Change app name in `pubspec.yaml`
5. ✅ Deploy to stores (Android/iOS)

---

**Ready to build? Let's go! 🚀**

```bash
flutter run
```

Press `r` for hot reload during development!
