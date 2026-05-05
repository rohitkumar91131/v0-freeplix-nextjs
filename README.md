# FreePlix — Movie & TV Streaming App

A modern streaming discovery app built with **Next.js 16**, powered by TMDB, Groq AI recommendations, and MongoDB.

[Continue working on v0 →](https://v0.app/chat/projects/prj_w6PKN2SMxj8PlJFv3ypmXbKWfQSp)

## Features

- 🎬 **Browse Movies & TV Shows** — trending, popular, and more via TMDB
- ✦ **For You feed** — personalized and AI-powered recommendations (Groq LLM)
- ✅ **Already Watched** — mark movies/shows you've seen; get "Because you watched X" recommendations
- ❤️ **Favorites** — save your favorite titles
- 🕐 **Watch History** — auto-tracked when you press Play
- ☁️ **MongoDB Sync** — when signed in with Google, your data syncs to the cloud
- 🔍 **Search** — search across movies and TV shows

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

Create a `.env.local` file in the project root:

```env
# TMDB — Required (no longer entered by users; set here)
NEXT_PUBLIC_TMDB_API_KEY=your_tmdb_api_v3_key

# MongoDB — Required for cloud data sync
MONGODB_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/freeplix

# Google OAuth — Required for sign-in
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret

# NextAuth
NEXTAUTH_SECRET=a_random_secret_string
NEXTAUTH_URL=http://localhost:3000   # set to your production URL in prod

# Groq — Required for AI recommendations
GROQ_API_KEY=your_groq_api_key
```

### Getting API Keys

| Key | Where to get it |
|-----|----------------|
| `NEXT_PUBLIC_TMDB_API_KEY` | [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api) — free account required |
| `MONGODB_URI` | [MongoDB Atlas](https://www.mongodb.com/atlas) — free tier available |
| `GROQ_API_KEY` | [console.groq.com/keys](https://console.groq.com/keys) |
| `GOOGLE_CLIENT_ID/SECRET` | [Google Cloud Console](https://console.cloud.google.com/) |

> **Note:** `NEXT_PUBLIC_TMDB_API_KEY` is the TMDB key that was previously entered manually by users. It is now set once in `.env.local` — users no longer need to enter it.

## How Data is Saved

- **Without sign-in** — data is stored in browser `localStorage` (persists across page refreshes).
- **With Google sign-in** — data syncs automatically to MongoDB. Sign in on any device to restore your favorites, watch history, and watched list.

## "Already Watched" Feature

1. Open any movie or TV show detail page.
2. Click **Mark as Watched**.
3. The movie appears in the **✅ Watched** tab on the home page.
4. The recommendation engine uses your watched list to suggest similar content, showing **"Because you watched [title]"** as the reason.

## Learn More

- [Next.js Documentation](https://nextjs.org/docs)
- [TMDB API](https://developer.themoviedb.org/docs)
- [Groq API](https://console.groq.com/)
- [MongoDB Atlas](https://www.mongodb.com/atlas)

<a href="https://v0.app/chat/api/kiro/clone/rohitkumar91131/v0-freeplix-nextjs" alt="Open in Kiro"><img src="https://pdgvvgmkdvyeydso.public.blob.vercel-storage.com/open%20in%20kiro.svg?sanitize=true" /></a>
