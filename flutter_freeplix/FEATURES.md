# Freeplix Flutter - Features Documentation

This document provides detailed information about each feature in the Freeplix Flutter app.

## Table of Contents
1. [Home Screen](#home-screen)
2. [Search Features](#search-features)
3. [Movie Details](#movie-details)
4. [Favorites System](#favorites-system)
5. [Watch History](#watch-history)
6. [AI Recommendations](#ai-recommendations)
7. [Theme & Settings](#theme--settings)
8. [Error Handling](#error-handling)

---

## Home Screen

### Overview
The home screen is the main entry point of the app, displaying trending movies and top-rated content.

### Features Included
- **Trending Movies**: Horizontal scrollable list of currently trending movies
- **Top Rated Section**: List of highest-rated movies
- **Infinite Scroll**: Automatically loads more movies as user scrolls
- **Quick Preview**: Movie cards show poster, title, rating, and release year
- **Tap to Details**: Tap any movie to view full details

### Implementation Details

**File**: `lib/pages/home_page.dart`

**Key Functions**:
```dart
_loadMovies()        // Fetch trending movies from TMDB
_loadTopRated()      // Fetch top-rated movies
_loadMoreMovies()    // Load next page of movies
_onScroll()          // Detect scroll to end and load more
```

**Data Flow**:
```
Home Page
  ↓
TMDBService.getTrendingMovies()
  ↓
Parse JSON response
  ↓
Display in ListView with pagination
```

### Performance Features
- Lazy loading of images with caching
- Pagination to limit data loading
- Shimmer loading effect during data fetch
- Efficient list building with ListView.builder

### Testing the Feature

1. Open the app
2. See trending movies displayed
3. Scroll down to load more
4. Top rated section shows below
5. Tap a movie to see details

---

## Search Features

### Overview
Search functionality allows users to find specific movies and filter by genre.

### Features Included
- **Real-Time Search**: Search as you type
- **Clear Button**: Quick clear of search results
- **Genre Filters**: Filter results by genre
- **Pagination**: Load more results
- **Results Count**: Shows number of results found
- **No Results**: Helpful message when no results

### Implementation Details

**File**: `lib/pages/search_page.dart`

**Key Functions**:
```dart
_search(query)       // Search for movies
_loadMoreResults()   // Pagination
_loadGenres()        // Fetch available genres
```

**Supported Filters**:
- Genre selection (single select)
- Query text matching
- Pagination (20 results per page)

### Data Structure

**Genre Model**:
```dart
{
  "id": 28,
  "name": "Action"
}
```

**Search Result Model**:
```dart
{
  "id": 550,
  "title": "Fight Club",
  "poster_path": "/...",
  "vote_average": 8.8,
  "release_date": "1999-10-15"
}
```

### Testing the Feature

1. Go to Search tab
2. Type "Marvel" in search box
3. See results appear in real-time
4. Tap a genre filter
5. Clear search with X button
6. Scroll to load more results

---

## Movie Details

### Overview
Detailed view of a single movie with comprehensive information and actions.

### Features Included
- **Movie Information**:
  - Backdrop image
  - Poster image
  - Title and rating
  - Overview/synopsis
  - Release date

- **Interactive Features**:
  - Add to/Remove from Favorites
  - Watch trailer on YouTube
  - Get AI recommendations
  - View cast and crew

- **Data Persistence**:
  - Automatic watch history tracking
  - Favorite status indicator
  - Rating display

### Implementation Details

**File**: `lib/pages/details_page.dart`

**Key Functions**:
```dart
_loadMovieDetails()      // Fetch full movie info
_toggleFavorite()        // Add/remove favorite
_playTrailer()           // Open YouTube trailer
_loadAIRecommendation()  // Get AI analysis
_checkFavorite()         // Check if favorited
```

**Data Fetched**:
```dart
{
  "id": 550,
  "title": "Fight Club",
  "overview": "An insomniac office worker...",
  "vote_average": 8.8,
  "release_date": "1999-10-15",
  "runtime": 139,
  "genres": [{"id": 18, "name": "Drama"}],
  "credits": {...},
  "videos": {...}
}
```

### Trailer Integration
- Uses YouTube URLs for playback
- Falls back to first video if no trailer
- Opens in native YouTube app or browser
- Error handling for unavailable videos

### Watch History
- **Automatically Tracks**:
  - Movie ID
  - Title
  - Poster path
  - Timestamp of view

- **Stored In**: Local device storage via GetStorage
- **Limit**: Keep last 50 items

### Testing the Feature

1. Tap any movie from home/search
2. See full details load
3. Tap favorite icon to add to favorites
4. Tap "Watch Trailer" to see YouTube video
5. Tap "Get AI Recommendation" for AI analysis
6. Go back and check watch history updated

---

## Favorites System

### Overview
Users can save their favorite movies for quick access and organization.

### Features Included
- **Add/Remove Favorites**: Tap heart icon to add/remove
- **Persistent Storage**: Favorites saved locally
- **Quick Access**: Dedicated favorites tab
- **Visual Indicator**: Heart icon shows favorite status
- **Bulk Operations**: Delete multiple favorites
- **List View**: Organized list with quick actions

### Implementation Details

**File**: `lib/pages/favorites_page.dart`

**Storage Service**:
```dart
StorageService.addFavorite(movieId)      // Add to favorites
StorageService.removeFavorite(movieId)   // Remove from favorites
StorageService.isFavorite(movieId)       // Check if favorited
StorageService.favorites                 // Get all favorites
```

**Data Structure**:
```dart
List<int> favorites = [550, 278, 389, ...]  // Movie IDs only
```

**Storage Location**: Device local storage (GetStorage)

### Features Detail

1. **Adding Favorites**:
   - Tap heart icon on any movie
   - Movie ID added to list
   - Visual feedback with icon change

2. **Viewing Favorites**:
   - Go to Favorites tab
   - See all favorite movies in list
   - Tap to view details
   - Long press for options

3. **Removing Favorites**:
   - Open popup menu on favorite item
   - Select "Remove"
   - Movie removed from list

### Performance

- Favorites stored as simple ID list
- Lightweight and fast lookup
- Lazy loading of movie details when viewing

### Testing the Feature

1. Add several movies to favorites
2. Go to Favorites tab
3. See all favorites listed
4. Tap a favorite to view details
5. Remove favorite via popup menu
6. Verify removal from list
7. Close and reopen app
8. Verify favorites persist

---

## Watch History

### Overview
Automatic tracking of all movies viewed by the user with timestamps.

### Features Included
- **Automatic Tracking**: Records every movie viewed
- **Timestamps**: Shows when movie was watched
- **Chronological Order**: Most recent first
- **Time Display**: Relative time (e.g., "2 days ago")
- **History Limit**: Keeps last 50 items
- **Clear Option**: Remove all history at once
- **Quick Access**: Dedicated history tab

### Implementation Details

**File**: `lib/pages/favorites_page.dart` (History tab)

**Storage Service**:
```dart
StorageService.addToHistory(movieId, title, poster)
StorageService.watchHistory                    // Get all
StorageService.clearHistory()                  // Clear all
```

**Data Structure**:
```dart
List<Map<String, dynamic>> history = [
  {
    "id": 550,
    "title": "Fight Club",
    "poster": "/...",
    "watchedAt": "2024-01-15T10:30:00.000Z"
  },
  ...
]
```

### Time Formatting

History items show human-readable timestamps:
- Today
- Yesterday
- X days ago
- X weeks ago
- X months ago

### Automatic Features

- **Entry Deduplication**: Removes previous entry when rewatching
- **Order Management**: New entries added to front
- **Size Management**: Keeps only 50 most recent

### Testing the Feature

1. Open different movie details
2. Go to Favorites tab → History
3. See movies in reverse chronological order
4. Check relative time display
5. Tap a history item to view details
6. Settings → Clear Watch History
7. Verify history cleared
8. Close and reopen app
9. Watch a movie again
10. Verify new history entry

---

## AI Recommendations

### Overview
Leverages Google's Generative AI to provide intelligent movie recommendations and analysis.

### Features Included
- **Movie Analysis**: AI-powered insights about a movie
- **Recommendation Generation**: Get suggestions based on movies
- **Favorite-Based**: Uses favorite movies for recommendations
- **Streaming Responses**: Real-time text generation
- **Error Handling**: Graceful fallbacks if AI unavailable

### Implementation Details

**File**: `lib/services/ai_service.dart`

**Key Functions**:
```dart
getMovieRecommendation()   // Generate recommendations
getMovieAnalysis()         // Analyze movie
getGenreRecommendations()  // Suggest genres
```

**API Used**: Google Generative AI (Gemini Pro)

**Prompts**:

1. **Recommendation Prompt**:
   ```
   Based on these favorite movies: [titles]
   Suggest a movie recommendation in one sentence.
   ```

2. **Analysis Prompt**:
   ```
   Analyze this movie briefly:
   Title: [title]
   Description: [desc]
   Provide a one-sentence insight.
   ```

### Configuration

Required API Key from: https://makersuite.google.com/app/apikey

Set in `lib/services/ai_service.dart`:
```dart
static const String _apiKey = 'your_key_here';
```

### Error Handling

- Network timeout handling
- Invalid API key detection
- Graceful error messages to user
- Fallback messages if AI unavailable

### Testing the Feature

1. **Setup**: Ensure Google AI API key is set
2. **View Details**: Open any movie details
3. **Click AI Button**: Tap "Get AI Recommendation"
4. **Wait**: See loading indicator
5. **Read Response**: See AI-generated text
6. **Test Variations**: Try different movies

### Performance Considerations

- AI calls are async and non-blocking
- Loading indicator during generation
- Caching of responses optional
- Network timeout: 30 seconds

---

## Theme & Settings

### Overview
Customization options for user experience including theme switching and data management.

### Features Included

#### Theme System
- **Dark Mode**: Comprehensive dark theme
- **Light Mode**: Clean light theme
- **Persistent Setting**: Theme choice saved
- **Instant Switch**: No app restart needed
- **Material Design 3**: Modern component styling

#### Settings Options
- **Clear History**: Remove all watch history
- **Clear Favorites**: Remove all favorite movies
- **Clear All Data**: Reset app completely
- **About Info**: App version and links
- **Licenses**: Open source attribution
- **Theme Toggle**: Easy dark/light switch

### Implementation Details

**File**: `lib/pages/settings_page.dart`

**Theme Service**:
```dart
ThemeService.toggleTheme()        // Switch themes
ThemeService.isDarkMode           // Current mode
ThemeService.lightTheme           // Light theme config
ThemeService.darkTheme            // Dark theme config
```

**Storage**:
```dart
StorageService.clearHistory()     // Clear watch history
StorageService.clearAll()         // Clear everything
```

### Theme Colors

**Light Theme**:
- Primary: `#0066FF` (Blue)
- Background: `#FFFFFF` (White)
- Surface: `#F5F5F5` (Light Gray)
- Text: `#000000` (Black)

**Dark Theme**:
- Primary: `#0066FF` (Blue)
- Background: `#1A1A1A` (Dark Gray)
- Surface: `#2A2A2A` (Lighter Dark Gray)
- Text: `#FFFFFF` (White)

### Data Management

**Clear History**:
- Removes all watch history entries
- Favorites remain
- Cannot be undone

**Clear All Data**:
- Removes watch history
- Removes all favorites
- Resets theme to default
- Cannot be undone

### Testing the Feature

1. Go to Settings tab
2. Toggle theme to dark mode
3. Check all screens update
4. Toggle back to light
5. Close and reopen app
6. Verify theme persisted
7. Tap "Clear Watch History"
8. Confirm removal
9. Verify history cleared
10. Test "Clear All Data"

---

## Error Handling

### Overview
Comprehensive error handling throughout the app for reliability and user experience.

### Error Types Handled

#### Network Errors
- No internet connection
- Request timeout
- Server unavailable
- DNS resolution failure

#### API Errors
- Invalid API key
- Rate limiting
- Server errors (5xx)
- Not found errors (4xx)

#### Data Errors
- Empty responses
- Invalid JSON
- Missing required fields
- Type mismatches

### Error Display Strategy

**User-Friendly Messages**:
```dart
try {
  // API call
} catch (e) {
  // Show message to user
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(content: Text('Error: ${e.toString()}'))
  );
}
```

**Debug Logging**:
```dart
print('[v0] Error loading movies: $e');  // Development
```

### Recovery Options

1. **Automatic Retry**: Failed requests can retry
2. **Cache Fallback**: Use cached data if available
3. **Default Values**: Show placeholder if data fails
4. **User Action**: Show button to retry

### Testing Error Handling

1. **No Internet**: Turn off WiFi/Mobile data
2. **Invalid API Key**: Change API key in service
3. **Server Error**: Simulate with mock response
4. **Timeout**: Set very low timeout value
5. **Empty Response**: Mock empty API response

---

## Feature Integration

### How Features Work Together

```
Home Page
    ↓ (Tap Movie)
Movie Details
    ├─ Add to Favorites → Favorites Page
    ├─ Watch Video → External YouTube
    ├─ Get AI Recommendation → AI Service
    └─ Auto add to History → Watch History

Search Page
    ↓ (Tap Result)
Movie Details (same as above)

Favorites Page
    ↓ (Tap Item)
Movie Details

Settings Page
    ├─ Clear History → Updates Favorites Page
    └─ Clear Data → Resets everything
```

### Data Flow

```
User Action
    ↓
Page Handler
    ↓
Service Layer (TMDB, Storage, AI)
    ↓
Local/Remote Data
    ↓
Update UI
    ↓
Display to User
```

---

## Performance Metrics

### Optimization Techniques Used

- **Image Caching**: Cached Network Image package
- **Lazy Loading**: ListView.builder for large lists
- **Pagination**: Load data in chunks
- **Async Operations**: Non-blocking API calls
- **Storage Efficiency**: Lightweight data structures
- **Memory Management**: Proper resource cleanup

### Target Performance

- Home page load: < 2 seconds
- Search: < 1 second per query
- Details page: < 1.5 seconds
- Theme switch: Instant (< 100ms)
- History save: < 100ms

---

## Future Enhancements

- [ ] User authentication
- [ ] Cloud sync of favorites
- [ ] Advanced filters
- [ ] Multi-language support
- [ ] Social sharing features
- [ ] Download for offline
- [ ] TV series support
- [ ] User ratings and reviews
- [ ] Notification system
- [ ] Analytics integration

---

## Support & Issues

For issues with specific features:

1. Check the console logs with `flutter logs`
2. Look for `[v0]` prefixed error messages
3. Verify API keys are set correctly
4. Check internet connection
5. Try clearing app data
6. Reinstall the app

---

**Happy exploring! 🎬**
