# Freeplix Flutter - Comprehensive Testing Guide

## Testing Overview

This document covers all testing aspects of the Freeplix Flutter application, including manual testing procedures, automated test setup, and troubleshooting.

---

## 1. Pre-Testing Setup

### Prerequisites
- Flutter installed (v3.0+)
- Android SDK and/or Xcode installed
- Emulator/simulator running or physical device connected
- API keys configured
- Dependencies installed (`flutter pub get`)

### Setup Commands

```bash
# Navigate to project
cd flutter_freeplix

# Get dependencies
flutter pub get

# Check Flutter setup
flutter doctor -v

# Verify API keys are set
grep -n "YOUR_" lib/services/*.dart
```

---

## 2. Manual Testing Procedures

### 2.1 Home Page Testing

#### Test Case: H1 - App Launch
```
Steps:
1. Launch app
2. Observe splash screen
3. Wait for home page to load

Expected Results:
✓ App launches without crashes
✓ Splash screen displays briefly
✓ Home page loads with trending movies
✓ No error messages displayed
✓ Images load properly
```

**Test Result:** [PASS/FAIL]

#### Test Case: H2 - Trending Movies Display
```
Steps:
1. Open home page
2. Observe movie grid
3. Check image loading
4. Verify movie information

Expected Results:
✓ Trending movies displayed in grid
✓ Movie posters load with caching
✓ Movie titles visible
✓ Rating stars display correctly
✓ Cards have proper shadows/borders
```

**Test Result:** [PASS/FAIL]

#### Test Case: H3 - Infinite Scroll
```
Steps:
1. Open home page
2. Scroll to bottom of list
3. Continue scrolling
4. Verify new movies load

Expected Results:
✓ New movies load automatically
✓ No loading freezes
✓ Scroll is smooth
✓ Pagination working correctly
✓ No duplicate movies shown
```

**Test Result:** [PASS/FAIL]

#### Test Case: H4 - Navigation to Details
```
Steps:
1. Click on any movie card
2. Observe details page loading
3. Verify all information displays

Expected Results:
✓ Details page opens smoothly
✓ Movie information loads
✓ Back navigation works
✓ Page transition is smooth
```

**Test Result:** [PASS/FAIL]

---

### 2.2 Search Feature Testing

#### Test Case: S1 - Search Box Functionality
```
Steps:
1. Navigate to search page
2. Tap search box
3. Type movie name (e.g., "Inception")
4. Observe results

Expected Results:
✓ Keyboard appears
✓ Text input works
✓ Search results display
✓ Results are relevant
✓ No crashes
```

**Test Result:** [PASS/FAIL]

#### Test Case: S2 - Genre Filtering
```
Steps:
1. Open search page
2. Tap filter dropdown
3. Select genre (e.g., Action)
4. Verify results

Expected Results:
✓ Genre dropdown displays
✓ Genre selection works
✓ Results filtered correctly
✓ Only selected genre shown
```

**Test Result:** [PASS/FAIL]

#### Test Case: S3 - Search Pagination
```
Steps:
1. Search for common movie (e.g., "movie")
2. Observe result list
3. Scroll to bottom
4. New results load

Expected Results:
✓ First page displays
✓ More results load on scroll
✓ No duplicate results
✓ Pagination is seamless
```

**Test Result:** [PASS/FAIL]

#### Test Case: S4 - Empty Search State
```
Steps:
1. Search for non-existent movie
2. Observe results

Expected Results:
✓ "No results found" message displays
✓ No error message
✓ Can search again
```

**Test Result:** [PASS/FAIL]

---

### 2.3 Movie Details Testing

#### Test Case: D1 - Details Display
```
Steps:
1. Open movie details
2. Scroll to view all info
3. Check all sections

Expected Results:
✓ Poster displays
✓ Backdrop displays
✓ Title and year visible
✓ Rating and votes shown
✓ Overview/synopsis visible
✓ Genre tags display
✓ All text readable and properly formatted
```

**Test Result:** [PASS/FAIL]

#### Test Case: D2 - Favorite Button
```
Steps:
1. Open movie details
2. Tap favorite button (heart icon)
3. Observe button state change
4. Go back and return

Expected Results:
✓ Button state changes (filled/outline)
✓ Visual feedback on tap
✓ State persists after navigation
✓ No crashes
```

**Test Result:** [PASS/FAIL]

#### Test Case: D3 - Trailer Playback
```
Steps:
1. Open movie with trailer
2. Tap trailer button
3. Observe video player opens
4. Try to play video
5. Test video controls

Expected Results:
✓ Video player opens
✓ Trailer plays (or error message if not available)
✓ Play/pause controls work
✓ Fullscreen available
✓ Can close player
```

**Test Result:** [PASS/FAIL]

#### Test Case: D4 - Watch History Tracking
```
Steps:
1. Open several movies (5+)
2. Spend 5+ seconds on each
3. Go to favorites/history
4. Check history section

Expected Results:
✓ Movies appear in watch history
✓ Timestamp accurate
✓ Movies in correct order
✓ Can tap history items
```

**Test Result:** [PASS/FAIL]

---

### 2.4 Favorites Management Testing

#### Test Case: F1 - Add to Favorites
```
Steps:
1. Open any movie
2. Tap favorite button
3. Go to favorites page
4. Check if movie appears

Expected Results:
✓ Movie added to favorites
✓ Visible in favorites list
✓ Favorite button shows as filled
✓ Data persists
```

**Test Result:** [PASS/FAIL]

#### Test Case: F2 - Remove from Favorites
```
Steps:
1. Open favorites list
2. Tap movie card
3. Tap favorite button (to unfavorite)
4. Return to favorites

Expected Results:
✓ Movie removed from list
✓ Favorite button shows as outline
✓ List updates immediately
✓ Data persists
```

**Test Result:** [PASS/FAIL]

#### Test Case: F3 - Favorites Persistence
```
Steps:
1. Add 5 movies to favorites
2. Close and reopen app
3. Check favorites list

Expected Results:
✓ All movies still there
✓ Data persisted correctly
✓ Order maintained
```

**Test Result:** [PASS/FAIL]

#### Test Case: F4 - Watch History View
```
Steps:
1. Watch several movies
2. Go to favorites page
3. Check history section
4. Verify timestamps

Expected Results:
✓ History shows all watched movies
✓ Timestamps are correct
✓ Recent items first
✓ Can navigate to details
```

**Test Result:** [PASS/FAIL]

---

### 2.5 Settings & Theme Testing

#### Test Case: T1 - Theme Toggle
```
Steps:
1. Open settings page
2. Toggle dark/light theme
3. Observe UI changes
4. Check all screens

Expected Results:
✓ Theme changes immediately
✓ Colors adjust correctly
✓ Text remains readable
✓ All pages reflect theme
✓ Icons visible in both themes
```

**Test Result:** [PASS/FAIL]

#### Test Case: T2 - Theme Persistence
```
Steps:
1. Set theme to dark
2. Close and reopen app
3. Check theme

Expected Results:
✓ Theme setting persists
✓ Same theme on restart
```

**Test Result:** [PASS/FAIL]

#### Test Case: T3 - Clear Favorites
```
Steps:
1. Add movies to favorites
2. Open settings
3. Tap "Clear Favorites"
4. Check favorites list

Expected Results:
✓ Confirmation dialog appears
✓ Favorites cleared on confirmation
✓ Favorites list now empty
✓ Favorite buttons show as outline everywhere
```

**Test Result:** [PASS/FAIL]

#### Test Case: T4 - Clear History
```
Steps:
1. Watch several movies
2. Open settings
3. Tap "Clear History"
4. Check history

Expected Results:
✓ Confirmation dialog appears
✓ History cleared on confirmation
✓ History list now empty
```

**Test Result:** [PASS/FAIL]

---

### 2.6 Error Handling Testing

#### Test Case: E1 - No Internet Connection
```
Steps:
1. Disable device internet
2. Try to load movies
3. Observe error handling

Expected Results:
✓ Error message displays
✓ No crashes
✓ Retry option available
✓ Cached data shows if available
```

**Test Result:** [PASS/FAIL]

#### Test Case: E2 - Invalid API Key
```
Steps:
1. Set invalid API key
2. Try to load movies
3. Observe response

Expected Results:
✓ API error handled gracefully
✓ Error message shown
✓ No crash
✓ Can fix and retry
```

**Test Result:** [PASS/FAIL]

#### Test Case: E3 - Timeout Handling
```
Steps:
1. Use slow network
2. Try to load data
3. Wait for timeout

Expected Results:
✓ Timeout handled gracefully
✓ Error message shown
✓ Retry available
✓ No app freeze
```

**Test Result:** [PASS/FAIL]

#### Test Case: E4 - Missing Images
```
Steps:
1. Load page with missing images
2. Observe fallback behavior

Expected Results:
✓ Placeholder shown
✓ No crashes
✓ Text still readable
✓ App continues to work
```

**Test Result:** [PASS/FAIL]

---

### 2.7 Performance Testing

#### Test Case: P1 - Load Time
```
Steps:
1. Time app launch
2. Time home page loading
3. Time search performance
4. Time image caching

Expected Results:
✓ App launches in < 3 seconds
✓ Home page loads in < 2 seconds
✓ Search results in < 1 second
✓ Cached images instant
```

**Test Result:** [PASS/FAIL]

#### Test Case: P2 - Scroll Performance
```
Steps:
1. Open home page
2. Scroll rapidly
3. Check for jank/stuttering

Expected Results:
✓ Smooth 60 FPS scrolling
✓ No frame drops
✓ No stuttering
✓ Images load smoothly
```

**Test Result:** [PASS/FAIL]

#### Test Case: P3 - Memory Usage
```
Steps:
1. Monitor memory usage
2. Navigate between screens
3. Check for memory leaks

Expected Results:
✓ Reasonable memory usage
✓ No memory leaks
✓ Memory stable after navigation
```

**Test Result:** [PASS/FAIL]

---

## 3. Automated Testing Setup

### 3.1 Unit Tests

```bash
# Create test file: test/services/tmdb_service_test.dart

void main() {
  group('TMDBService', () {
    test('getTrendingMovies returns valid data', () async {
      // Test implementation
    });

    test('searchMovies returns correct results', () async {
      // Test implementation
    });

    test('getMovieDetails returns complete info', () async {
      // Test implementation
    });
  });
}
```

### 3.2 Widget Tests

```bash
# Create test file: test/widgets/movie_card_test.dart

void main() {
  group('MovieCard Widget', () {
    testWidgets('displays movie information', (WidgetTester tester) async {
      // Test implementation
    });

    testWidgets('navigates to details on tap', (WidgetTester tester) async {
      // Test implementation
    });
  });
}
```

### 3.3 Integration Tests

```bash
# Create test file: integration_test/app_test.dart

void main() {
  testWidgets('Full app flow', (WidgetTester tester) async {
    // Load app
    // Tap search
    // Enter query
    // Verify results
    // Tap movie
    // Verify details
  });
}
```

### Run Tests

```bash
# Run all unit tests
flutter test

# Run with coverage
flutter test --coverage

# Run integration tests
flutter test integration_test/

# Run specific test file
flutter test test/services/tmdb_service_test.dart
```

---

## 4. Testing Checklist

### Pre-Release Testing
- [ ] All features manually tested on Android device
- [ ] All features manually tested on iOS device (if available)
- [ ] All features manually tested on web (if available)
- [ ] No crashes encountered
- [ ] All error cases handled
- [ ] Performance acceptable
- [ ] Theme toggle works correctly
- [ ] Data persistence verified
- [ ] API integration working
- [ ] Images caching working

### Build Testing
- [ ] Clean build succeeds
- [ ] APK builds without errors
- [ ] App installs successfully
- [ ] First launch succeeds
- [ ] No console errors
- [ ] analyze returns no critical issues

### Regression Testing
- [ ] Previous features still work
- [ ] No functionality broken
- [ ] UI unchanged unexpectedly
- [ ] Performance not degraded

---

## 5. Bug Reporting Template

When you find a bug, use this template:

```markdown
## Bug Title
[Clear, concise title]

## Description
[Detailed description of the issue]

## Steps to Reproduce
1. Step 1
2. Step 2
3. Step 3

## Expected Result
[What should happen]

## Actual Result
[What actually happens]

## Environment
- Flutter Version: [version]
- Device: [device/emulator]
- OS: [Android/iOS]

## Screenshots/Logs
[Attach relevant screenshots or logs]

## Severity
- [ ] Critical (app crash)
- [ ] High (major feature broken)
- [ ] Medium (feature partially broken)
- [ ] Low (minor issue/typo)
```

---

## 6. Troubleshooting Test Failures

### Common Issues and Solutions

#### Issue: "Package flutter not found"
```bash
# Solution:
flutter pub get
flutter pub upgrade
```

#### Issue: "Device not found"
```bash
# Solution:
flutter devices  # List available devices

# For emulator:
flutter emulators
flutter emulators launch emulator_name

# For physical device:
# Enable USB debugging and connect
```

#### Issue: "API key not valid"
```bash
# Solution:
# Update API key in lib/services/tmdb_service.dart
# Get new key from: https://www.themoviedb.org/settings/api
```

#### Issue: "Image loading fails"
```bash
# Solution:
# Check internet connection
# Verify image URLs are accessible
# Check image caching implementation
```

#### Issue: "Test times out"
```bash
# Solution:
# Increase timeout:
testWidgets('test', (tester) async {
  final timeout = Duration(seconds: 10);
  await tester.pumpWidget(MyApp());
}, timeout: Timeout(Duration(seconds: 10)));
```

---

## 7. Performance Benchmarks

Target performance metrics:

| Metric | Target | Current |
|--------|--------|---------|
| App Launch Time | < 3s | - |
| Home Page Load | < 2s | - |
| Search Response | < 1s | - |
| Scroll FPS | 60 | - |
| Memory Usage | < 200MB | - |
| Image Load (cached) | < 500ms | - |

---

## 8. Testing on Different Devices

### Recommended Devices for Testing

#### Android
- Physical Device (Samsung/Pixel)
- Emulator API 31 (Android 12)
- Emulator API 34 (Android 14)

#### iOS
- Physical iPhone (if available)
- iOS Simulator (iPhone 14+)
- Different screen sizes (SE, Pro Max)

### Test Different Screen Sizes

```
- Mobile: 360x640 (small phone)
- Mobile: 412x915 (standard phone)
- Tablet: 768x1024 (iPad)
- Large: 1080x2560 (large phone)
```

---

## 9. Continuous Testing Recommendations

1. **Daily**: Run automated tests
2. **Before Commit**: Manual smoke tests
3. **Before Release**: Full testing cycle
4. **Post-Release**: Monitor crash reports

---

## 10. Contact & Support

For testing issues or questions:
- Check GitHub Issues
- Review documentation
- Test on multiple devices
- Enable verbose logging for debugging

---

Last updated: April 26, 2026

**Testing Status:** Ready for comprehensive testing
**Next Step:** Execute testing checklist before release
