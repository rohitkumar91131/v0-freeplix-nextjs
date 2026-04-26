# Freeplix Flutter - Complete Setup Guide

This guide walks you through setting up and building the Freeplix Flutter app from scratch.

## Table of Contents
1. [Prerequisites](#prerequisites)
2. [Flutter Installation](#flutter-installation)
3. [Project Setup](#project-setup)
4. [API Keys Configuration](#api-keys-configuration)
5. [Building for Android](#building-for-android)
6. [Building for iOS](#building-for-ios)
7. [Running on Devices](#running-on-devices)
8. [Troubleshooting](#troubleshooting)

---

## Prerequisites

Before you start, ensure your system meets these requirements:

### For All Platforms
- **Git** - [Download Git](https://git-scm.com/downloads)
- **A Text Editor** - VS Code, Android Studio, or Xcode

### For Android
- **Android Studio** - [Download](https://developer.android.com/studio)
- **Android SDK** (API level 21 or higher)
- **Java Development Kit (JDK)** - Usually comes with Android Studio

### For iOS (macOS Only)
- **Xcode** - [Download from App Store](https://apps.apple.com/us/app/xcode/id497799835)
- **CocoaPods** - Will be installed automatically
- **macOS** - 10.14 or later

### For Web
- **Any modern browser** - Chrome, Firefox, Safari, Edge

---

## Flutter Installation

### 1. Download Flutter SDK

**Option A: Using Git (Recommended)**

```bash
# Clone Flutter repository
git clone https://github.com/flutter/flutter.git -b stable

# Add Flutter to PATH (Linux/macOS)
export PATH="$PATH:$(pwd)/flutter/bin"

# On Windows, add the flutter\bin directory to your PATH in Environment Variables
```

**Option B: Download Binary**

1. Visit [flutter.dev/docs/get-started/install](https://flutter.dev/docs/get-started/install)
2. Download the appropriate version for your OS
3. Extract to a desired location
4. Add the `flutter/bin` directory to your PATH

### 2. Verify Installation

```bash
# Check Flutter installation
flutter --version

# Doctor check (shows issues if any)
flutter doctor

# Install missing dependencies
flutter doctor --android-licenses
flutter doctor --ios-licenses
```

### 3. Install Android Studio Components (Android)

```bash
# Start Android Studio and follow setup wizard
# Install Android SDK Platform 33 or higher
# Install Android SDK Build-Tools
# Install Android Emulator
```

---

## Project Setup

### 1. Clone/Open the Project

```bash
cd flutter_freeplix
```

### 2. Get Flutter Packages

```bash
flutter pub get

# Or use pub.dev cache
flutter pub get --offline
```

### 3. Check Flutter Setup

```bash
flutter doctor

# Output should show:
# ✓ Flutter
# ✓ Android toolchain (for Android)
# ✓ Xcode (for iOS)
# ✓ Chrome (for Web)
```

### 4. Verify Project Structure

```bash
# List important directories
ls -la lib/
ls -la android/
ls -la ios/
ls -la pubspec.yaml
```

---

## API Keys Configuration

### TMDB API Key (Required)

The Movie Database (TMDB) provides the movie data for this app.

**Step 1: Create TMDB Account**
1. Go to [www.themoviedb.org](https://www.themoviedb.org)
2. Click "Sign Up"
3. Fill in your details and verify email

**Step 2: Get API Key**
1. Log in to TMDB
2. Go to **Settings** → **API**
3. Click **Create** or use existing API key
4. Copy the **API Key (v3 auth)**

**Step 3: Configure in App**

Open `lib/services/tmdb_service.dart`:

```dart
// Line 7 - Replace YOUR_TMDB_API_KEY with your actual key
static const String _apiKey = 'paste_your_tmdb_api_key_here';
```

**Step 4: Verify Connection**

```bash
# Run the app
flutter run

# Check console for:
# [v0] Loaded XX trending movies
```

### Google Generative AI Key (Optional - for AI Features)

This API provides AI-powered movie recommendations.

**Step 1: Create Google AI Account**
1. Go to [makersuite.google.com/app/apikey](https://makersuite.google.com/app/apikey)
2. Click **Create API Key**
3. Copy the generated API key

**Step 2: Configure in App**

Open `lib/services/ai_service.dart`:

```dart
// Line 6 - Replace YOUR_GOOGLE_AI_API_KEY
static const String _apiKey = 'paste_your_google_ai_key_here';
```

**Step 3: Verify**

In the app, click "Get AI Recommendation" on any movie details page.

---

## Building for Android

### Option 1: Quick Build (One Command)

```bash
./build_and_run.sh build-android
# Or on Windows:
build_and_run.bat build-android
```

### Option 2: Manual Build

**Debug APK** (for testing)
```bash
flutter build apk --debug

# Output: build/app/outputs/flutter-apk/app-debug.apk
```

**Release APK** (for production/distribution)
```bash
flutter build apk --release

# Output: build/app/outputs/flutter-apk/app-release.apk
```

**App Bundle** (for Google Play Store)
```bash
flutter build appbundle --release

# Output: build/app/outputs/bundle/release/app-release.aab
```

### Android Build Configuration

Edit `android/app/build.gradle`:

```gradle
android {
    compileSdkVersion 34  // Update as needed
    
    defaultConfig {
        applicationId = "com.example.flutter_freeplix"
        minSdkVersion 21   // Minimum Android version
        targetSdkVersion 34
        versionCode 1
        versionName "1.0.0"
    }
}
```

### Signing APK for Release

**Step 1: Create Signing Key**

```bash
keytool -genkey -v -keystore ~/freeplix.keystore \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias freeplix
```

**Step 2: Create `android/key.properties`**

```properties
storePassword=your_store_password
keyPassword=your_key_password
keyAlias=freeplix
storeFile=/path/to/freeplix.keystore
```

**Step 3: Build Signed APK**

```bash
flutter build apk --release
```

---

## Building for iOS

### Prerequisites
- macOS 10.14 or later
- Xcode 12.0 or later
- CocoaPods (auto-installed)

### Quick Build

```bash
./build_and_run.sh build-ios
```

### Manual Build

**Debug Build**
```bash
flutter build ios --debug
```

**Release Build**
```bash
flutter build ios --release
```

### iOS Build Configuration

Edit `ios/Podfile`:

```ruby
platform :ios, '12.0'  # Minimum iOS version

post_install do |installer|
  installer.pods_project.targets.each do |target|
    flutter_additional_ios_build_settings(target)
  end
end
```

### Running on Physical Device

```bash
# Connect your iPhone to Mac via USB

# See connected devices
flutter devices

# Run on device
flutter run -d <device-id>
```

### Building for App Store

1. Open Xcode project:
```bash
open ios/Runner.xcworkspace
```

2. Configure signing:
   - Select "Runner" project
   - Go to Signing & Capabilities
   - Select Team

3. Archive and upload:
```bash
flutter build ios --release
# Then use Xcode to archive and upload to App Store Connect
```

---

## Running on Devices

### Android Device/Emulator

**Step 1: Enable USB Debugging** (Physical Device)
- Go to Settings → About Phone
- Tap Build Number 7 times
- Go to Developer Options
- Enable USB Debugging
- Connect via USB

**Step 2: Run the App**

```bash
# List devices
flutter devices

# Run on specific device
flutter run -d <device-id>

# Or just run (auto-selects if only one)
flutter run
```

### iOS Device

```bash
# Trust developer certificate on device if needed
# Settings → General → VPN & Device Management

# Run on device
flutter run -d <device-id>
```

### Web

```bash
flutter run -d chrome

# Or specify browser:
flutter run -d edge
flutter run -d safari
```

### Android Emulator

```bash
# List available emulators
flutter emulators

# Create new emulator (if needed)
flutter emulators create --name android_dev

# Run emulator
flutter emulators launch android_dev

# Run app
flutter run
```

---

## Troubleshooting

### General Issues

**Issue: "Flutter: command not found"**
- Solution: Add Flutter bin directory to PATH
- Or use: `~/flutter/bin/flutter` (full path)

**Issue: "Android SDK not found"**
- Solution: Set `ANDROID_SDK_ROOT` environment variable
  ```bash
  export ANDROID_SDK_ROOT=~/Android/sdk
  ```

**Issue: "Xcode not found"** (iOS)
- Solution: Install Xcode from App Store
- Agree to license:
  ```bash
  sudo xcode-select --switch /Applications/Xcode.app/Contents/Developer
  sudo xcodebuild -license accept
  ```

### Build Issues

**Issue: "pubspec.yaml has conflicts"**
```bash
flutter clean
rm -rf pubspec.lock
flutter pub get
```

**Issue: "Gradle build failed"** (Android)
```bash
cd android
./gradlew clean build
cd ..
flutter build apk --release
```

**Issue: "Pod install failed"** (iOS)
```bash
cd ios
rm -rf Pods Podfile.lock
cd ..
flutter pub get
flutter build ios
```

### Runtime Issues

**Issue: "API key not set" error**
- Check that API keys are properly set in service files
- No quotes, just the key value
- Example: `static const String _apiKey = 'sk_12345abcde...';`

**Issue: "No internet connection" error**
- Check device internet connection
- Try restarting the app
- Check TMDB API status

**Issue: "Images not loading"**
- Ensure internet connection
- Check TMDB API key is valid
- Clear app cache: `flutter clean`

**Issue: "App crashes on startup"**
- Check console logs: `flutter logs`
- Look for `[v0]` prefixed error messages
- Ensure API keys are set

---

## Development Workflow

### Hot Reload Development

```bash
# Start development server
flutter run

# In console, press 'r' for hot reload
# Press 'R' for hot restart
# Press 'q' to quit
```

### Debugging

```bash
# Verbose output
flutter run -v

# Check logs
flutter logs

# Dart DevTools
flutter pub global activate devtools
devtools

# In browser, go to http://localhost:9100
```

### Testing

```bash
# Run all tests
flutter test

# Test specific file
flutter test test/services/tmdb_service_test.dart

# With coverage
flutter test --coverage
```

---

## Performance Optimization

### Build Optimization

```bash
# Optimize APK size
flutter build apk --release --obfuscate --split-debug-info=debug_info/

# Check APK size
ls -lh build/app/outputs/flutter-apk/app-release.apk
```

### Code Optimization

```bash
# Analyze code for issues
flutter analyze

# Format code
flutter format lib/

# Find unused variables/imports
flutter pub pub global activate dart_code_metrics
dcm analyze lib/
```

---

## Next Steps

1. **Customize the App**
   - Edit colors in `lib/services/theme_service.dart`
   - Change app name in `pubspec.yaml`
   - Update app icon in `android/app/src/main/res/`

2. **Add More Features**
   - Implement user authentication
   - Add local database with sqflite
   - Integrate with streaming services

3. **Deploy to Stores**
   - [Google Play Store](https://play.google.com/console)
   - [Apple App Store](https://appstoreconnect.apple.com)

4. **Monitor and Analytics**
   - Add Firebase Analytics
   - Track user behavior
   - Monitor crashes with Sentry

---

## Additional Resources

- [Flutter Documentation](https://flutter.dev/docs)
- [TMDB API Documentation](https://developers.themoviedb.org/3)
- [Google Generative AI](https://ai.google.dev/)
- [GetX Documentation](https://github.com/jonataslaw/getx)
- [Dart Language Guide](https://dart.dev/guides)

---

## Support

If you encounter issues not covered here:

1. Check the GitHub Issues
2. Review Flutter Doctor output
3. Check API service status
4. Review console logs with `flutter logs`
5. Enable verbose mode: `flutter run -v`

---

**Happy building! 🚀**
