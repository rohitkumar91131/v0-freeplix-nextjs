import { generateText } from 'ai';
import { createGroq } from '@ai-sdk/groq';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { getServerTMDBClient } from '@/lib/tmdb-server';

export const dynamic = 'force-dynamic';

type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

type DiscoverBody = {
  messages?: ChatMessage[];
  selectedMovies?: string[];
  excludeTitles?: string[];
  recommendationCount?: number;
  availability?: {
    netflix?: boolean;
    prime?: boolean;
  };
  runtimeMinutes?: number | null;
  watchParty?: string;
  watchlist?: string[];
};

type AIRecommendation = {
  title: string;
  year?: number;
  why: string;
  contentWarning: string;
  setting: string;
  snack: string;
  recasting: string;
};

type AIPayload = {
  summary: string;
  vibe: 'default' | 'sci-fi' | 'horror' | 'romance' | 'comedy' | 'drama' | 'action' | 'mystery';
  debate?: string;
  recommendations: AIRecommendation[];
};

type TMDBMovieResult = {
  id: number;
  media_type?: 'movie';
  isFallback?: boolean;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  overview: string;
  release_date: string;
  vote_average: number;
  runtime?: number;
  genres?: { id: number; name: string }[];
};

type CachedTMDBValue = TMDBMovieResult | null;

const TEN_MINUTES_MS = 10 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
const AI_CACHE_TTL_MS = TEN_MINUTES_MS;
const TMDB_CACHE_TTL_MS = ONE_HOUR_MS;
const DEBATE_TRIGGER_PATTERN = /which|konsi|versus|vs/i;
const DEFAULT_RECOMMENDATION_COUNT = 1;

const aiResponseCache = new Map<string, { expiresAt: number; data: AIPayload }>();
const tmdbMovieCache = new Map<string, { expiresAt: number; data: CachedTMDBValue }>();

const responseSchema = z.object({
  summary: z.string().describe('Conversational response with clear reasoning and next-step suggestions.'),
  vibe: z.enum(['default', 'sci-fi', 'horror', 'romance', 'comedy', 'drama', 'action', 'mystery']),
  debate: z.string().optional(),
  recommendations: z.array(z.object({
    title: z.string(),
    year: z.number().optional(),
    why: z.string(),
    contentWarning: z.string(),
    setting: z.string(),
    snack: z.string(),
    recasting: z.string(),
  })).min(1),
});

function toCacheKey(parts: {
  messages: ChatMessage[];
  selectedMovies: string[];
  availability: { netflix?: boolean; prime?: boolean };
  runtimeMinutes: number | null;
  watchParty: string;
  watchlist: string[];
  excludeTitles: string[];
  recommendationCount: number;
  shouldDebate: boolean;
}) {
  const messageKey = parts.messages
    .map((message) => `${message.role}:${message.content.trim()}`)
    .join('||');
  const selectedMovies = [...parts.selectedMovies].sort((a, b) => a.localeCompare(b));
  const watchlist = [...parts.watchlist].sort((a, b) => a.localeCompare(b));
  const excludeTitles = [...parts.excludeTitles].sort((a, b) => a.localeCompare(b));
  const availability = `${parts.availability.netflix ? 1 : 0}-${parts.availability.prime ? 1 : 0}`;

  return [
    messageKey,
    selectedMovies.join('|'),
    availability,
    String(parts.runtimeMinutes ?? ''),
    parts.watchParty.trim(),
    watchlist.join('|'),
    excludeTitles.join('|'),
    String(parts.recommendationCount),
    parts.shouldDebate ? 'debate' : 'normal',
  ].join('###');
}

function buildPrompt(input: DiscoverBody, latestPrompt: string, shouldDebate: boolean, recommendationCount: number) {
  const selected = input.selectedMovies?.length
    ? `Reference movies selected by user: ${input.selectedMovies.join(', ')}.`
    : 'No reference movies selected.';

  const providers: string[] = [];
  if (input.availability?.netflix) providers.push('Netflix');
  if (input.availability?.prime) providers.push('Prime Video');
  const providerConstraint = providers.length
    ? `Prefer recommendations likely available on: ${providers.join(', ')}. Mention "likely availability" carefully.`
    : 'No streaming provider restriction.';

  const runtimeConstraint = input.runtimeMinutes && input.runtimeMinutes > 0
    ? `Only suggest movies with runtime less than or equal to ${input.runtimeMinutes} minutes when possible.`
    : 'No runtime limit.';

  const watchParty = input.watchParty?.trim()
    ? `Watch-party demographics/context: ${input.watchParty.trim()}`
    : 'No watch-party demographics provided.';

  const watchlistContext = input.watchlist?.length
    ? `User watchlist sample: ${input.watchlist.slice(0, 15).join(', ')}. Use it for personalization and surprise picks.`
    : 'Watchlist is empty.';
  const excludeContext = input.excludeTitles?.length
    ? `Do not recommend these already-watched titles: ${input.excludeTitles.slice(0, 50).join(', ')}.`
    : 'No explicit already-watched exclusions provided.';

  return `
You are a Groq-powered movie discovery assistant for FreePlix.

You must understand:
- internet/gen-z slang
- vague scene/dialog descriptions ("man on island talking to volleyball" => infer likely movie)
- follow-up context from conversation history

Return only real, existing movies.
Return at least ${recommendationCount} recommendations in the recommendations array, and each item must include:
- why
- content warning ("Safe: Dog lives", or concise warning)
- perfect viewing setting
- perfect snack pairing
- fun recasting mini-story

${providerConstraint}
${runtimeConstraint}
${watchParty}
${watchlistContext}
${excludeContext}
${selected}

If the user asks "which one" between two selected movies, produce a short debate in "debate".
Debate mode right now: ${shouldDebate ? 'ON' : 'OFF'}

Latest user request:
${latestPrompt}
`;
}

function extractJsonObject(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?[\s\n]*/i, '').replace(/[\s\n]*```$/, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown parse error';
    throw new Error(`Failed to parse AI response as JSON: ${message}`);
  }
}

async function searchMovieInTMDB(title: string, year: number | undefined): Promise<CachedTMDBValue> {
  const normalizedTitle = title.trim().toLowerCase();
  const key = `${normalizedTitle}::${year ?? ''}`;
  const now = Date.now();
  const cached = tmdbMovieCache.get(key);
  if (cached && cached.expiresAt > now) return cached.data;

  const client = getServerTMDBClient();
  const results = await client.searchMovies(title, 1);
  const exact = results.find((movie) => movie.title.toLowerCase() === normalizedTitle);
  const best = exact ?? results[0] ?? null;

  if (!best) {
    tmdbMovieCache.set(key, { data: null, expiresAt: now + TMDB_CACHE_TTL_MS });
    return null;
  }

  const details = await client.getMovieDetails(best.id);
  tmdbMovieCache.set(key, { data: details, expiresAt: now + TMDB_CACHE_TTL_MS });
  return details;
}

function toFallbackMovie(rec: AIRecommendation): TMDBMovieResult {
  const normalizedTitle = rec.title.normalize('NFKC').trim().toLowerCase().slice(0, 200);
  const hashBuffer = createHash('sha1')
    .update(`${normalizedTitle}-${rec.year ?? ''}`)
    .digest();
  const hashInt = hashBuffer.readInt32BE(0);
  const fallbackId = hashInt === 0 ? -1 : -Math.abs(hashInt);

  return {
    id: fallbackId,
    media_type: 'movie',
    isFallback: true,
    title: rec.title,
    poster_path: null,
    backdrop_path: null,
    overview: rec.why,
    release_date: rec.year ? `${rec.year}-01-01` : '',
    vote_average: 0,
  };
}

export async function POST(request: Request) {
  try {
    if (!process.env.GROQ_API_KEY) {
      return Response.json({ error: 'GROQ_API_KEY is not configured' }, { status: 500 });
    }

    const input = (await request.json()) as DiscoverBody;
    const messages = input.messages ?? [];
    const latestPrompt = messages[messages.length - 1]?.content?.trim();

    if (!latestPrompt) {
      return Response.json({ error: 'Prompt is required' }, { status: 400 });
    }

    const shouldDebate = (input.selectedMovies?.length ?? 0) === 2 && DEBATE_TRIGGER_PATTERN.test(latestPrompt);
    const recommendationCount = Math.max(1, Math.min(20, Number(input.recommendationCount ?? DEFAULT_RECOMMENDATION_COUNT)));
    const cacheKey = toCacheKey({
      messages,
      selectedMovies: input.selectedMovies ?? [],
      availability: input.availability ?? {},
      runtimeMinutes: input.runtimeMinutes ?? null,
      watchParty: input.watchParty ?? '',
      watchlist: (input.watchlist ?? []).slice(0, 20),
      excludeTitles: (input.excludeTitles ?? []).slice(0, 80),
      recommendationCount,
      shouldDebate,
    });

    const now = Date.now();
    const cachedAI = aiResponseCache.get(cacheKey);
    let payload: AIPayload;

    if (cachedAI && cachedAI.expiresAt > now) {
      payload = cachedAI.data;
    } else {
      const groq = createGroq({ apiKey: process.env.GROQ_API_KEY });
      const prompt = buildPrompt(input, latestPrompt, shouldDebate, recommendationCount);
      const historyContext = messages
        .slice(0, -1)
        .map((message) => `${message.role.toUpperCase()}: ${message.content}`)
        .join('\n');

      const { text } = await generateText({
        model: groq('llama-3.3-70b-versatile'),
        temperature: 0.6,
        prompt: `${prompt}

Conversation history:
${historyContext || 'None'}

Return ONLY valid JSON with this exact shape:
{
  "summary": "string",
  "vibe": "<one of: default, sci-fi, horror, romance, comedy, drama, action, mystery>",
  "debate": "string",
  "recommendations": [
    {
      "title": "string",
      "year": 2020,
      "why": "string",
      "contentWarning": "string",
      "setting": "string",
      "snack": "string",
      "recasting": "string"
    }
  ]
}

Rules:
- vibe must be one of: default, sci-fi, horror, romance, comedy, drama, action, mystery
- debate can be omitted if not needed
- recommendations must contain at least ${recommendationCount} items
- no markdown
- no explanation text before or after JSON`,
      });

      const parsed = extractJsonObject(text);
      payload = responseSchema.parse(parsed);
      aiResponseCache.set(cacheKey, { data: payload, expiresAt: Date.now() + AI_CACHE_TTL_MS });
    }

    const excludedTitles = new Set((input.excludeTitles ?? []).map((title) => title.trim().toLowerCase()));
    const filteredRecommendations = payload.recommendations.filter(
      (rec) => !excludedTitles.has(rec.title.trim().toLowerCase())
    );

    const detailPromises = filteredRecommendations.map((rec) => searchMovieInTMDB(rec.title, rec.year));
    const tmdbDetails = await Promise.all(detailPromises);
    const movies = filteredRecommendations.map((rec, index) => {
      // Keep card count stable even when TMDB cannot resolve some AI titles.
      const tmdb = tmdbDetails[index] ?? toFallbackMovie(rec);
      return {
        ...tmdb,
        media_type: tmdb.media_type ?? 'movie',
        isFallback: tmdb.isFallback ?? false,
        why: rec.why,
        contentWarning: rec.contentWarning,
        setting: rec.setting,
        snack: rec.snack,
        recasting: rec.recasting,
      };
    });

    return Response.json({
      summary: payload.summary,
      vibe: payload.vibe,
      debate: payload.debate,
      movies,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown server error';
    return Response.json({ error: message }, { status: 500 });
  }
}
