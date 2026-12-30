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
# TMDB — Required (backend only)
TMDB_API_KEY=your_tmdb_api_v3_key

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
| `TMDB_API_KEY` | [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api) — free account required |
| `MONGODB_URI` | [MongoDB Atlas](https://www.mongodb.com/atlas) — free tier available |
| `GROQ_API_KEY` | [console.groq.com/keys](https://console.groq.com/keys) |
| `GOOGLE_CLIENT_ID/SECRET` | [Google Cloud Console](https://console.cloud.google.com/) |

> **Note:** `TMDB_API_KEY` stays on the server. Users are never asked to paste TMDB keys into the frontend.

## How Data is Saved

- **Without sign-in** — data is stored in browser `localStorage` (persists across page refreshes).
- **With Google sign-in** — data syncs automatically to MongoDB. Sign in on any device to restore your favorites, watch history, and watched list.

## "Already Watched" Feature

1. Open any movie or TV show detail page.
2. Click **Mark as Watched**.
3. The movie appears in the **✅ Watched** tab on the home page.
4. The recommendation engine uses your watched list to suggest similar content, showing **"Because you watched [title]"** as the reason.

## Transparent Actor Portraits (Server-Side SSR + GitHub Storage)

The `/person/[id]` actor details page supports optional server-side transparent WebP cutout portraits stored in a **separate GitHub repository**, with MongoDB storing lightweight cache metadata and distributed leases only (never image binaries or Base64).

- **Safe default:** Disabled (`ACTOR_PORTRAITS_ENABLED=false`). When disabled or if any dependency fails, the page renders the original TMDB portrait without errors.
- **No client ML or tokens:** All segmentation (`@imgly/background-removal-node` + `sharp`), GitHub Contents API commits (`@octokit/rest`), and cache lookups run strictly on the Node.js server.
- **Setup:**
  1. Create a separate public GitHub repository (e.g., `rohitkumar91131/freeplix-actor-images`) initialized with a `README.md` on `main`. Do not store secrets in it.
  2. Create a fine-grained GitHub PAT scoped **only** to that asset repository with **Contents: Read and write** and an expiration/rotation schedule.
  3. Set the `ACTOR_PORTRAITS_*` variables from `.env.example` in your server environment (keep `ACTOR_PORTRAITS_ENABLED=false` in preview deployments unless pointed at an isolated sandbox repo).
  4. Review AGPL obligations for `@imgly/background-removal-node`, verify image modification/redistribution permissions, and review GitHub raw / jsDelivr usage terms before enabling in production.
- **Rollback:** Set `ACTOR_PORTRAITS_ENABLED=false` to immediately revert to original TMDB portraits without deleting previously generated assets or Mongo metadata.
- **Vercel runtime note:** Local Linux measurements show `/person/[id]` traces ~172 MB uncompressed (including `@imgly/background-removal-node` model shards, Linux `onnxruntime-node` `.so` libraries, and `sharp`/`libvips`), with ~870–1080 MB RSS and ~8.6–11.2s cold / ~4.2s warm CPU inference on `medium`/`small`. Verify preview deployment bundle size, memory, and function duration limits before enabling in production (or offload generation to a separate server-side worker if serverless latency/memory limits are exceeded).

## Learn More

- [Next.js Documentation](https://nextjs.org/docs)
- [TMDB API](https://developer.themoviedb.org/docs)
- [Groq API](https://console.groq.com/)
- [MongoDB Atlas](https://www.mongodb.com/atlas)

<a href="https://v0.app/chat/api/kiro/clone/rohitkumar91131/v0-freeplix-nextjs" alt="Open in Kiro"><img src="https://pdgvvgmkdvyeydso.public.blob.vercel-storage.com/open%20in%20kiro.svg?sanitize=true" /></a>
