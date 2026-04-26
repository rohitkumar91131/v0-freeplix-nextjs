# Freeplix Flutter - Deployment Guide

## Overview

This guide covers the complete deployment process for Freeplix Flutter across all platforms (Android, iOS, Web).

## Pre-Deployment Checklist

### 1. Environment Setup
- [ ] Flutter SDK installed (v3.0+)
- [ ] Android SDK installed (for Android builds)
- [ ] Xcode installed (for iOS builds) - macOS only
- [ ] Git configured with proper credentials
- [ ] API keys configured in the project

### 2. API Configuration
Before deploying, ensure all API keys are set:

```bash
# Edit lib/services/tmdb_service.dart
# Set: static const String apiKey = 'YOUR_TMDB_API_KEY';
# Get key from: https://www.themoviedb.org/settings/api

# (Optional) Edit lib/services/ai_service.dart
# Set: static const String geminiApiKey = 'YOUR_GOOGLE_AI_API_KEY';
# Get key from: https://aistudio.google.com/app/apikey
```

### 3. Code Quality Checks

Run all quality checks before deployment:

```bash
# Run linter
flutter analyze

# Format code
flutter format lib/

# Run tests (when tests are added)
flutter test
```

---

## Android Deployment

### 1. Build Release APK

```bash
# Clean previous builds
flutter clean

# Get dependencies
flutter pub get

# Build release APK
flutter build apk --release -v

# APK location: build/app/outputs/flutter-apk/app-release.apk
```

### 2. Setup for Google Play Store

#### Create Signed APK
```bash
# Generate keystore (one-time)
keytool -genkey -v -keystore ~/key.jks -keyalgorithm RSA -keysize 2048 -validity 10000 -alias upload

# Create key.properties file
# android/key.properties:
storePassword=<password>
keyPassword=<password>
keyAlias=upload
storeFile=<path-to-key.jks>

# Build signed APK
flutter build apk --release -v
```

#### Create Google Play Account
1. Go to https://play.google.com/console
2. Create new app entry
3. Fill required information:
   - App name: Freeplix
   - Category: Entertainment/Movies
   - Rating: Content rating questionnaire
4. Create app release

#### Upload to Google Play
1. In Play Console, go to Release > Production
2. Upload APK file
3. Add release notes
4. Review and submit

### 3. Optional: Create App Bundle for Play Store

```bash
# Build app bundle (preferred by Play Store)
flutter build appbundle --release -v

# Output: build/app/outputs/bundle/release/app-release.aab
# Upload this to Play Console instead of APK
```

---

## iOS Deployment

### Prerequisites
- macOS with Xcode 12+
- Apple Developer Account ($99/year)
- iOS deployment certificate
- Provisioning profiles

### 1. Build Release App

```bash
# Clean build
flutter clean

# Get dependencies
flutter pub get

# Build release app
flutter build ios --release -v

# Output: build/ios/iphoneos/Runner.app
```

### 2. Create Archive for App Store

```bash
# Build and create iOS archive
open ios/Runner.xcworkspace

# In Xcode:
# 1. Select "Any iOS Device (arm64)" as build target
# 2. Product > Archive
# 3. Organizer will open after archive completes
```

### 3. Upload to App Store

```bash
# Option 1: Using Xcode
# - In Organizer, select archive
# - Click "Distribute App"
# - Select "App Store Connect"
# - Follow upload wizard

# Option 2: Using transporter
# - Download from App Store Connect
# - transporter upload -file app.ipa -username apple@example.com
```

### 4. App Store Connect Setup

1. Go to https://appstoreconnect.apple.com
2. Create new app entry:
   - Name: Freeplix
   - Primary Language: English
   - Bundle ID: com.example.freeplix
   - SKU: freeplix-001
3. Fill app information:
   - App Icon
   - Screenshots
   - Description
   - Keywords
   - Support URL
4. Set pricing and availability
5. Submit for review

---

## Web Deployment

### 1. Build Web Release

```bash
# Build optimized web app
flutter build web --release -v

# Output directory: build/web/
```

### 2. Deploy to Firebase Hosting

```bash
# Install Firebase CLI
npm install -g firebase-tools

# Initialize Firebase
firebase init hosting

# Deploy
firebase deploy --only hosting
```

### 3. Deploy to Vercel

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy from build/web
vercel deploy --prod
```

### 4. Deploy to Netlify

```bash
# Install Netlify CLI
npm install -g netlify-cli

# Deploy
netlify deploy --prod --dir=build/web
```

---

## Testing Before Deployment

### Manual Testing Checklist

#### Home Page
- [ ] Trending movies load correctly
- [ ] Infinite scroll works
- [ ] Movie cards display properly
- [ ] Images load with caching
- [ ] Navigation to details works

#### Search Feature
- [ ] Search box appears
- [ ] Real-time search works
- [ ] Filter dropdown appears
- [ ] Pagination works
- [ ] Results display correctly

#### Movie Details
- [ ] Poster and backdrop display
- [ ] All info displays (rating, votes, etc.)
- [ ] Favorite button works
- [ ] History tracking works
- [ ] Trailer button appears

#### Favorites
- [ ] Add to favorites works
- [ ] Favorite list shows all items
- [ ] Remove from favorites works
- [ ] Data persists after app restart

#### Settings
- [ ] Theme toggle works
- [ ] Theme persists after app restart
- [ ] Clear favorites works
- [ ] Clear history works

#### Offline Functionality
- [ ] Cached movies display without internet
- [ ] Favorite list visible offline
- [ ] History visible offline
- [ ] Settings persist offline

### Automated Testing (when tests added)

```bash
# Run all tests
flutter test

# Run with coverage
flutter test --coverage

# Generate coverage report
genhtml coverage/lcov.info -o coverage/html
```

---

## Troubleshooting Deployment Issues

### Android Build Issues

**Issue: Gradle sync fails**
```bash
# Solution:
flutter clean
flutter pub get
flutter pub upgrade
```

**Issue: Permission errors**
```bash
# Add to android/app/build.gradle:
android {
    compileSdkVersion 34
    
    defaultConfig {
        targetSdkVersion 34
    }
}
```

### iOS Build Issues

**Issue: Pod installation fails**
```bash
# Solution:
cd ios
rm -rf Pods Podfile.lock
cd ..
flutter clean
flutter pub get
flutter build ios --release
```

**Issue: Code signing errors**
```bash
# Solution:
# In Xcode: Signing & Capabilities
# Select correct team and provisioning profile
```

### Web Build Issues

**Issue: Build size too large**
```bash
# Solution:
flutter build web --release --split-debug-info build/web_debug
```

---

## Release Notes Template

When releasing on app stores, use this template:

```
**Freeplix v1.0.0**

✨ **Features**
- Browse trending movies with infinite scroll
- Advanced search with genre filtering
- Detailed movie information and ratings
- YouTube trailer playback
- Favorites/Watchlist functionality
- Watch history tracking
- AI-powered movie recommendations
- Dark/Light theme support

🔧 **Technical Improvements**
- Optimized image caching
- Improved error handling
- Better offline support
- Performance enhancements

🐛 **Bug Fixes**
- Fixed occasional network timeouts
- Improved theme persistence

📝 **Notes**
- Requires TMDB API key for full functionality
- AI recommendations optional (requires Google AI API key)
```

---

## Version Management

### Semantic Versioning

Follow semantic versioning (MAJOR.MINOR.PATCH):

- **MAJOR** (1.0.0): Breaking changes
- **MINOR** (1.1.0): New features
- **PATCH** (1.0.1): Bug fixes

### Update Version in pubspec.yaml

```yaml
version: 1.0.0+1

# Format: app_version+build_number
# app_version: User-facing version
# build_number: Internal build number (increments each build)
```

---

## Post-Deployment

### Monitor App Performance

1. **Google Play Console**
   - Crashes and ANRs
   - User reviews and ratings
   - Download statistics
   - Retention metrics

2. **App Store Connect**
   - Crash reports
   - Sales data
   - Reviews
   - Download trends

3. **Analytics** (if integrated)
   - User engagement
   - Feature usage
   - Error tracking

### Collect User Feedback

- Encourage app store reviews
- Monitor social media mentions
- Check support email/tickets
- Respond to user reports

### Plan Updates

1. Fix reported issues
2. Implement feature requests
3. Optimize performance
4. Update documentation

---

## Rollback Procedure

If critical issues occur after release:

### Google Play Store
1. Go to Release Management > Production
2. Click on problematic release
3. Click "Remove from Store"
4. Upload previous stable version

### App Store
1. Go to TestFlight
2. Select previous stable build
3. Submit for review
4. Upon approval, set as current release

---

## Security Best Practices

Before final deployment:

- [ ] No hardcoded API keys in code
- [ ] API keys in secure configuration files
- [ ] HTTPS for all network requests
- [ ] Input validation on user data
- [ ] Proper error handling (no sensitive info in logs)
- [ ] Code analysis passed without critical issues
- [ ] No debug logs in production code
- [ ] Proper permission handling
- [ ] Secure local storage (flutter_secure_storage)

---

## Support and Maintenance

### Update Flutter and Dependencies

```bash
# Check for updates
flutter upgrade

# Update dependencies
flutter pub upgrade

# Check for issues
flutter analyze
flutter test
```

### Continuous Integration

Consider setting up CI/CD pipeline:

- GitHub Actions
- Codemagic
- Bitrise

This automates testing and building before each release.

---

## FAQ

**Q: How often should I release updates?**
A: Regular updates (monthly or quarterly) help with app store ranking and user retention.

**Q: What if build fails on certain device?**
A: Test on multiple devices/emulators before release. Use Firebase Test Lab for automated device testing.

**Q: How do I handle API key security?**
A: Never commit keys to git. Use environment variables or secure configuration files.

**Q: Can I deploy to multiple platforms simultaneously?**
A: Yes, but stagger releases (Android first, then iOS) for easier rollback if issues occur.

---

For more information, refer to:
- [Flutter Documentation](https://flutter.dev/docs)
- [Google Play Console Help](https://support.google.com/googleplay/android-developer/)
- [App Store Connect Help](https://help.apple.com/app-store-connect)

Last updated: April 26, 2026
