# FreePlix - User Guide for New Features

## Quick Start

### 1. Setting Up API Keys

1. Click the profile dropdown in the top-right corner
2. Select **"API Keys"** from the menu
3. Add your Groq API key to enable AI recommendations
4. Save your TMDB API key if not already configured

**Why?** The app needs a Groq API key to generate personalized recommendations based on your watch history.

---

## Feature Usage

### AI Recommendations (Groq-Powered)

**What it does:** Analyzes your watch history and favorites, then uses Groq AI to suggest content you might enjoy.

**How to use:**
1. Add some items to your watch history or favorites
2. Go to the home page
3. Scroll to the top - you'll see "AI Recommendations" section
4. The recommendations are smart and get better as you watch more content

**Tech:** Uses Groq's llama-3.3-70b-versatile model for fast, accurate recommendations

**Caching:** Recommendations are cached for 24 hours to save API calls and load faster on return visits

---

### Infinite Scroll

**What it does:** Automatically loads more items as you scroll down, instead of showing everything at once.

**How to use:**
1. Go to the home page
2. Switch between "Movies" or "TV Shows" tabs
3. Scroll down naturally - more items load automatically
4. No need to click "Next" or "Load More" buttons

**Benefits:**
- Faster initial page load
- Smooth scrolling experience
- Better performance
- Works on search results too

---

### Skeleton Loaders

**What it does:** Shows elegant placeholder animations while content is loading.

**Where you'll see it:**
- Home page (when switching tabs)
- Detail pages (movie/TV show info)
- Player page (when loading video player)
- Anywhere content takes time to load

**Why it matters:** Instead of blank screens or "Loading..." text, you see a polished skeleton that shows what's coming

---

### Resume From Season X

**What it does:** Remembers which season/episode you were watching and offers to resume.

**How to use:**
1. Watch a TV show using the player
2. Return to the show's detail page
3. Instead of "Play Now", button shows "Resume from Season 3" (or whatever you watched)
4. Click it to continue from where you left off

**Storage:** Uses browser cookies, so it persists across sessions even if you close the browser

---

### API Key Management

**What it does:** Securely store and manage your API keys in one place.

**Features:**
- **Add keys:** Form to add new TMDB or Groq API keys
- **View keys:** See your keys (masked for security - shows only first 4 and last 4 characters)
- **Edit keys:** Update any key anytime
- **Delete keys:** Remove keys you no longer need
- **Confirmation:** Get warning dialogs for dangerous actions

**Security Notes:**
- Keys are stored in your browser's localStorage (local, not sent to server)
- Displayed keys are partially masked
- Only you can see your own keys

---

## Tips for Best Experience

### Recommendations
- Watch more items and add favorites for better recommendations
- Recommendations refresh every 24 hours for fresh suggestions
- Check back daily for new personalized picks

### Watch History
- TV shows automatically remember your progress
- The resume button appears on any TV show you've started
- Season/episode data is stored locally in cookies

### Performance
- Infinite scroll loads items in batches for smooth experience
- Skeleton loaders show while waiting for content
- All data caching is automatic - no configuration needed

---

## Keyboard Shortcuts (In Player)

When watching content, use these shortcuts:
- **Space** - Play/Pause
- **F** - Full Screen
- **M** - Mute/Unmute
- **Arrow Keys** - Skip forward/backward

---

## Troubleshooting

### "AI Recommendations" section is empty
**Solution:** Watch at least one item or add something to favorites, then reload the page

### "Resume from Season X" button doesn't appear
**Solution:** Make sure you've watched that TV show before. The button only appears for TV shows you've started

### API Key errors
**Solution:** 
1. Go to API Keys page
2. Check that your Groq key is valid
3. Copy the exact key from Groq dashboard
4. Delete the old one and add the correct one

### Recommendations are slow to generate
**Solution:** This is normal on first load (takes 5-10 seconds). After that, they're cached for 24 hours and load instantly

---

## About Groq

Groq is a fast inference engine that powers the AI recommendations. It uses a large language model (LLM) to analyze your viewing patterns and suggest content you'll love. The Groq API key is what enables this feature.

If you don't have one, you can get it from [groq.com](https://groq.com)

---

## Privacy & Data

- API keys are stored only in your browser
- Watch history and favorites are stored locally
- No data is sent to external servers except to Groq API for recommendations
- Cookies are used only for watch position and recommendation caching
- You can clear all data anytime from API Keys page

---

Enjoy your enhanced FreePlix experience!
