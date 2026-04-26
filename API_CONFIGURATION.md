# API Configuration Guide

## TMDB API Setup (Fixed Authentication)

### What Changed?
The app now uses **Bearer Token authentication** instead of the old API key parameter method.

### CURL Example (What We're Using Now)
```bash
curl --request GET \
  --url 'https://api.themoviedb.org/3/movie/11' \
  --header 'Authorization: Bearer YOUR_TMDB_ACCESS_TOKEN'
```

### Where to Get Your TMDB Access Token

1. **Go to:** https://www.themoviedb.org/settings/api
2. **Sign In:** Use your TMDB account
3. **Create API Key:** Click "Create" under "API"
4. **Choose "Developer":** Select this option for access tokens
5. **Copy the Access Token:** You'll see your v3 or v4 access token
6. **Use the Token:** This is your `TMDB_API_KEY`

### Setting Up in Vercel

#### Option 1: Vercel Dashboard
1. Go to your Vercel project settings
2. Navigate to **Variables** tab
3. Click **Add New**
4. Key: `TMDB_API_KEY`
5. Value: Paste your TMDB access token
6. Click **Save**

#### Option 2: Vercel CLI
```bash
vercel env add TMDB_API_KEY
# Paste your token when prompted
```

#### Option 3: .env.local (Local Development)
Create `.env.local` in your Flutter project:
```
TMDB_API_KEY=your_token_here
```

### Verify It Works
The app should now:
- ✅ Load trending movies without 401 errors
- ✅ Search for movies successfully
- ✅ Fetch detailed movie information
- ✅ Show ratings and reviews

### Troubleshooting

#### Still Getting 401 Errors?
- ✗ Check that `TMDB_API_KEY` is properly set in environment variables
- ✗ Verify the token is not expired (TMDB tokens can expire)
- ✗ Make sure you're using the **access token**, not the API key
- ✗ Rebuild the app after changing environment variables

#### Can't Find Your Token?
Go to TMDB > Settings > API > Find your API key
For v4 API: Look for "API Read Access Token (v4 auth)"

---

## Groq API Setup (For AI Recommendations)

### Get Your API Key
1. **Visit:** https://console.groq.com/keys
2. **Sign In/Create Account:** Use Groq credentials
3. **Create New API Key:** Click the button
4. **Copy the Key:** This is your `GROQ_API_KEY`

### Add to Vercel
Same process as TMDB:
1. Go to **Variables** in Vercel project settings
2. Add: `GROQ_API_KEY` = Your Groq API key
3. Save and redeploy

### What It Does
- Powers the "Get AI Recommendation" button on movie details
- Provides intelligent movie suggestions based on your favorites
- Requires valid API key to work

---

## Testing API Connectivity

### Check TMDB Connection
Run this in your Flutter app console:
```dart
final service = TMDBService();
final movies = await service.getTrendingMovies();
print('✅ Connected! Found ${movies['results'].length} trending movies');
```

### Common API Endpoints
```
GET /trending/movie/week       - Trending movies
GET /search/movie?query=...    - Search movies
GET /movie/{id}                - Movie details
GET /movie/top_rated           - Top rated movies
GET /genre/movie/list          - All genres
GET /discover/movie            - Browse by genre
```

---

## Environment Variables Summary

| Variable | Value | Required |
|----------|-------|----------|
| `TMDB_API_KEY` | Your TMDB access token | ✅ Yes |
| `GROQ_API_KEY` | Your Groq API key | ❌ No* |

*Groq API is optional. The app works without it, but AI recommendations won't function.

---

## Deployment Checklist

- [ ] TMDB_API_KEY set in Vercel project variables
- [ ] GROQ_API_KEY set in Vercel project variables (optional)
- [ ] Environment variables reloaded (redeploy after adding vars)
- [ ] App successfully fetches trending movies
- [ ] Search functionality works without 401 errors
- [ ] Movie details load without errors
- [ ] Dark/Light theme switching works

---

## Support

If you continue experiencing 401 errors:
1. Check that your token is valid at https://www.themoviedb.org/settings/api
2. Verify it's an access token, not an API key
3. Make sure you're using the v4 auth header format
4. Redeploy your app after updating environment variables

**Last Updated:** April 26, 2026
**API Version:** TMDB v3 (with v4 auth bearer token)
