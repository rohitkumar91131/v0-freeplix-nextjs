import { generateText } from 'ai';
import { createGroq } from '@ai-sdk/groq';
import { z } from 'zod';

// 1. TYPE SAFETY: Define the expected structure of incoming media items
interface MediaItem {
  id: number;
  title?: string;
  name?: string;
  media_type?: string;
  type?: string;
  first_air_date?: string;
  overview?: string;
  genres?: { name: string }[];
}

const recommendationsResponseSchema = z.object({
  speciality: z.string().describe("One ruthless, poetic sentence diagnosing the user's cinematic psychology."),
  recommendations: z.array(
    z.object({
      title: z.string(),
      type: z.enum(['movie', 'tv']),
      reason: z.string().describe('A deeply psychological, emotionally piercing reason under 25 words mentioning pacing, visual atmosphere, or character decay.'),
      id: z.number(),
    })
  ).length(10),
});

function extractJsonObject(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?[\s\n]*/i, '').replace(/[\s\n]*```$/, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown parse error';
    throw new Error(`Failed to parse AI response as JSON: ${message}`);
  }
}

// 2. PERFORMANCE: Efficiently get a random sample without shuffling massive arrays
function getRandomSample<T>(array: T[], sampleSize: number): T[] {
  const shuffled = [...array].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, Math.min(sampleSize, array.length));
}

export async function POST(request: Request) {
  try {
    const { watchHistory = [], favorites = [] } = await request.json();

    if (!process.env.GROQ_API_KEY) {
      return Response.json(
        { error: 'GROQ_API_KEY is not configured' },
        { status: 500 }
      );
    }

    const groq = createGroq({
      apiKey: process.env.GROQ_API_KEY,
    });

    const combinedHistory: MediaItem[] = [...watchHistory, ...favorites];

    // 3. COLD START HANDLING: If the user is brand new and has no history
    if (combinedHistory.length === 0) {
      return Response.json({
        speciality: "A blank slate. Your cinematic journey has yet to begin.",
        recommendations: [
          { title: "Everything Everywhere All at Once", type: "movie", reason: "A chaotic masterpiece to jumpstart your existential cinema journey.", id: 545609 },
          { title: "Severance", type: "tv", reason: "A pristine, unsettling thriller that questions the nature of work and identity.", id: 95396 },
          { title: "Parasite", type: "movie", reason: "A flawless, darkly comedic dissection of class warfare and human greed.", id: 496243 },
          { title: "Succession", type: "tv", reason: "Shakespearean tragedy disguised as a modern corporate boardroom drama.", id: 76331 },
          { title: "Spider-Man: Into the Spider-Verse", type: "movie", reason: "A visual explosion that redefines what animated storytelling can achieve.", id: 324857 },
          { title: "The Bear", type: "tv", reason: "High-anxiety, hyper-realistic kitchen chaos that heals as much as it hurts.", id: 137437 },
          { title: "Arrival", type: "movie", reason: "A deeply emotional, non-linear approach to sci-fi, language, and grief.", id: 329865 },
          { title: "Dark", type: "tv", reason: "A mind-bending, atmospheric time-travel puzzle that demands your full attention.", id: 70523 },
          { title: "Whiplash", type: "movie", reason: "A pulse-pounding, anxiety-inducing exploration of ambition and abuse.", id: 244786 },
          { title: "Chernobyl", type: "tv", reason: "A terrifying, masterfully crafted recount of the cost of lies.", id: 87108 }
        ],
        timestamp: Date.now(),
      });
    }

    // Get 15 random items for this specific generation
    const recentWatchesArray = getRandomSample(combinedHistory, 15);

    const recentWatches = recentWatchesArray
      .map((item) => {
        const mediaType = item.media_type || item.type || (item.first_air_date ? 'tv' : 'movie');
        return `
Title: ${item.title || item.name}
Type: ${mediaType}
Overview: ${item.overview || 'No overview'}
Genres: ${Array.isArray(item.genres) ? item.genres.map((g) => g.name).join(', ') : 'Unknown'}`;
      })
      .join('\n');

    // 4. DYNAMIC RANDOMIZATION: Lenses and Tones
    const psychologicalLenses = [
      "Focus heavily on the user's hidden appetite for tragedy, isolation, and emotional devastation.",
      "Prioritize mind-bending, surreal, and structurally unconventional narratives.",
      "Lean into atmospheric, slow-burn stories that explore profound loneliness and quiet beauty.",
      "Highlight chaotic, high-adrenaline narratives with morally bankrupt antiheroes.",
      "Seek out stories of existential dread mixed with hyper-stylized visual masterpieces.",
      "Analyze their tolerance for emotional vulnerability, seeking films about broken people finding connection.",
      "Focus intensely on paranoia, psychological decay, and the terrifying depths of the human mind."
    ];
    
    const tones = [
      "clinical, detached, and brutally honest",
      "poetic, dramatic, and slightly unhinged",
      "hyper-intellectual and deeply philosophical"
    ];

    const randomLens = psychologicalLenses[Math.floor(Math.random() * psychologicalLenses.length)];
    const randomTone = tones[Math.floor(Math.random() * tones.length)];

    // 5. MASTERCLASS PROMPT
    const prompt = `
Adopt a voice that is ${randomTone}. You are an avant-garde cinematic psychoanalyst. 
You do not just recommend media; you diagnose the soul through screen-time. 

Your task is to decode the user's subconscious desires, emotional addictions, and unhealed traumas based on their watch history. 

CURRENT PSYCHOLOGICAL LENS APPLIED FOR THIS SESSION:
"${randomLens}"

USER WATCH DATA:
${recentWatches}

MISSION:
Generate EXACTLY 10 highly obscure, critically sharp, and deeply personal recommendations.
Make the user feel completely exposed. The recommendations must feel like a mirror reflecting their hidden psyche.

STRICT RULES:
- Include a mix of movies and TV shows.
- ABSOLUTELY NO MAINSTREAM BLOCKBUSTERS (Do not recommend Marvel, Stranger Things, Breaking Bad, The Office, etc. Dig deeper into cinematic history, foreign films, and cult classics).
- Recommendations must be drastically different from standard algorithm outputs.
- Think psychologically, philosophically, and aesthetically.

REASON EXAMPLES (DO THIS):
- "Its brutalist architecture and suffocating silence perfectly match your craving for existential dread and emotional starvation."
- "A chaotic, neon-soaked fever dream that satisfies your subconscious addiction to self-destructive, hyper-masculine antiheroes."

FORBIDDEN REASONS (NEVER DO THIS):
- "Because you like sci-fi and action."
- "It has great acting and a good plot."
- "Similar to other things you watched."
`;

    const { text } = await generateText({
      model: groq('llama-3.3-70b-versatile'),
      prompt: `${prompt}

Return ONLY valid JSON with this exact shape:
{
  "speciality": "string",
  "recommendations": [
    {
      "title": "string",
      "type": "movie",
      "reason": "string",
      "id": 0
    }
  ]
}

Rules:
- type must be either "movie" or "tv"
- recommendations must contain exactly 10 items
- no markdown
- no explanation text before or after JSON`,
      temperature: 0.9,
    });

    const parsed = extractJsonObject(text);
    const object = recommendationsResponseSchema.parse(parsed);

    return Response.json({
      speciality: object.speciality,
      recommendations: object.recommendations,
      timestamp: Date.now(),
    });

  } catch (error: any) {
    console.error('[v0] Recommendations API Error:', error.message);
    return Response.json(
      { error: error.message || 'Failed to generate recommendations' },
      { status: 500 }
    );
  }
}
