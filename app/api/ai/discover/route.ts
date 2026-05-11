import { streamObject } from 'ai';
import { createGroq } from '@ai-sdk/groq';
import { z } from 'zod';
import { getServerTMDBClient } from '@/lib/tmdb-server';

export const dynamic = 'force-dynamic';

type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

type DiscoverBody = {
  messages?: ChatMessage[];
  selectedMovies?: string[];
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
  })).max(10),
});

function toCacheKey(parts: {
  messages: ChatMessage[];
  selectedMovies: string[];
  availability: { netflix?: boolean; prime?: boolean };
  runtimeMinutes: number | null;
  watchParty: string;
  watchlist: string[];
  shouldDebate: boolean;
}) {
  const messageKey = parts.messages
    .map((message) => `${message.role}:${message.content.trim()}`)
    .join('||');
  const selectedMovies = [...parts.selectedMovies].sort((a, b) => a.localeCompare(b));
  const watchlist = [...parts.watchlist].sort((a, b) => a.localeCompare(b));
  const availability = `${parts.availability.netflix ? 1 : 0}-${parts.availability.prime ? 1 : 0}`;

  return [
    messageKey,
    selectedMovies.join('|'),
    availability,
    String(parts.runtimeMinutes ?? ''),
    parts.watchParty.trim(),
    watchlist.join('|'),
    parts.shouldDebate ? 'debate' : 'normal',
  ].join('###');
}

function buildPrompt(input: DiscoverBody, latestPrompt: string, shouldDebate: boolean) {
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

  return `
You are a Groq-powered movie discovery assistant for FreePlix.

You must understand:
- internet/gen-z slang
- vague scene/dialog descriptions ("man on island talking to volleyball" => infer likely movie)
- follow-up context from conversation history

Return only real, existing movies.
Each recommendation must include:
- why
- content warning ("Safe: Dog lives", or concise warning)
- perfect viewing setting
- perfect snack pairing
- fun recasting mini-story

${providerConstraint}
${runtimeConstraint}
${watchParty}
${watchlistContext}
${selected}

If the user asks "which one" between two selected movies, produce a short debate in "debate".
Debate mode right now: ${shouldDebate ? 'ON' : 'OFF'}

Latest user request:
${latestPrompt}
`;
}

function enqueueLine(controller: ReadableStreamDefaultController<Uint8Array>, payload: unknown, encoder: TextEncoder) {
  controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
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

export async function POST(request: Request) {
  const encoder = new TextEncoder();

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
    const cacheKey = toCacheKey({
      messages,
      selectedMovies: input.selectedMovies ?? [],
      availability: input.availability ?? {},
      runtimeMinutes: input.runtimeMinutes ?? null,
      watchParty: input.watchParty ?? '',
      watchlist: (input.watchlist ?? []).slice(0, 20),
      shouldDebate,
    });

    const now = Date.now();
    const cachedAI = aiResponseCache.get(cacheKey);

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          if (cachedAI && cachedAI.expiresAt > now) {
            enqueueLine(controller, { type: 'meta', vibe: cachedAI.data.vibe }, encoder);
            enqueueLine(controller, { type: 'text-delta', delta: cachedAI.data.summary }, encoder);
            if (cachedAI.data.debate) {
              enqueueLine(controller, { type: 'debate', value: cachedAI.data.debate }, encoder);
            }

            const detailPromises = cachedAI.data.recommendations.map((rec) => searchMovieInTMDB(rec.title, rec.year));
            const tmdbDetails = await Promise.all(detailPromises);

            cachedAI.data.recommendations.forEach((rec, index) => {
              const tmdb = tmdbDetails[index];
              if (!tmdb) return;
              enqueueLine(controller, {
                type: 'movie',
                movie: {
                  ...tmdb,
                  why: rec.why,
                  contentWarning: rec.contentWarning,
                  setting: rec.setting,
                  snack: rec.snack,
                  recasting: rec.recasting,
                },
              }, encoder);
            });

            enqueueLine(controller, { type: 'done' }, encoder);
            controller.close();
            return;
          }

          const groq = createGroq({ apiKey: process.env.GROQ_API_KEY });
          const prompt = buildPrompt(input, latestPrompt, shouldDebate);
          const historyContext = messages
            .slice(0, -1)
            .map((message) => `${message.role.toUpperCase()}: ${message.content}`)
            .join('\n');

          const result = streamObject({
            model: groq('llama-3.3-70b-versatile'),
            mode: 'json',
            temperature: 0.6,
            schema: responseSchema,
            prompt: `${prompt}\n\nConversation history:\n${historyContext || 'None'}`,
          });

          let streamedSummary = '';
          let streamedVibe: AIPayload['vibe'] = 'default';
          let debateText = '';

          for await (const partial of result.partialObjectStream) {
            if (partial.vibe && partial.vibe !== streamedVibe) {
              streamedVibe = partial.vibe;
              enqueueLine(controller, { type: 'meta', vibe: streamedVibe }, encoder);
            }

            if (partial.summary && partial.summary.length > streamedSummary.length) {
              const delta = partial.summary.slice(streamedSummary.length);
              streamedSummary = partial.summary;
              enqueueLine(controller, { type: 'text-delta', delta }, encoder);
            }

            if (partial.debate && partial.debate !== debateText) {
              debateText = partial.debate;
              enqueueLine(controller, { type: 'debate', value: debateText }, encoder);
            }
          }

          const finalObject = await result.object;
          const payload: AIPayload = {
            summary: finalObject.summary,
            vibe: finalObject.vibe,
            debate: finalObject.debate,
            recommendations: finalObject.recommendations,
          };

          aiResponseCache.set(cacheKey, { data: payload, expiresAt: Date.now() + AI_CACHE_TTL_MS });

          const detailPromises = payload.recommendations.map((rec) => searchMovieInTMDB(rec.title, rec.year));
          const tmdbDetails = await Promise.all(detailPromises);

          payload.recommendations.forEach((rec, index) => {
            const tmdb = tmdbDetails[index];
            if (!tmdb) return;
            enqueueLine(controller, {
              type: 'movie',
              movie: {
                ...tmdb,
                why: rec.why,
                contentWarning: rec.contentWarning,
                setting: rec.setting,
                snack: rec.snack,
                recasting: rec.recasting,
              },
            }, encoder);
          });

          enqueueLine(controller, { type: 'done' }, encoder);
          controller.close();
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Failed to process AI stream';
          enqueueLine(controller, { type: 'error', message }, encoder);
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown server error';
    return Response.json({ error: message }, { status: 500 });
  }
}
