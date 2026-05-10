import { generateText } from 'ai';
import { createGroq } from '@ai-sdk/groq';

// Helper function to shuffle an array so the AI doesn't see the exact same list order
function shuffleArray(array: any[]) {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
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

    const combinedHistory = [...watchHistory, ...favorites];

    // 1. DYNAMIC RANDOMIZATION: Shuffle the history so the top 15 are always different
    const shuffledHistory = shuffleArray(combinedHistory);

    const recentWatches = shuffledHistory
      .slice(0, 15)
      .map((item: any) => {
        const mediaType =
          item.media_type ||
          item.type ||
          (item.first_air_date ? 'tv' : 'movie');

        return `
Title: ${item.title || item.name}
Type: ${mediaType}
Overview: ${item.overview || 'No overview'}
Genres: ${
  Array.isArray(item.genres)
    ? item.genres.map((g: any) => g.name).join(', ')
    : 'Unknown'
}`;
      })
      .join('\n');

    // 2. DYNAMIC LENS: Force the AI to analyze the user from a different psychological angle every time
    const psychologicalLenses = [
      "Focus heavily on the user's hidden appetite for tragedy, isolation, and emotional devastation.",
      "Prioritize mind-bending, surreal, and structurally unconventional narratives.",
      "Lean into atmospheric, slow-burn stories that explore profound loneliness and quiet beauty.",
      "Highlight chaotic, high-adrenaline narratives with morally bankrupt antiheroes.",
      "Seek out stories of existential dread mixed with hyper-stylized visual masterpieces.",
      "Analyze their tolerance for emotional vulnerability, seeking films about broken people finding connection.",
      "Focus intensely on paranoia, psychological decay, and the terrifying depths of the human mind."
    ];
    
    const randomLens = psychologicalLenses[Math.floor(Math.random() * psychologicalLenses.length)];

    // 3. MASTERCLASS PROMPT
    const prompt = `
You are an avant-garde cinematic psychoanalyst. You do not just recommend media; you diagnose the soul through screen-time. 

Your task is to decode the user's subconscious desires, emotional addictions, and unhealed traumas based on their watch history. 

CURRENT PSYCHOLOGICAL LENS APLIED FOR THIS SESSION:
"${randomLens}"

USER WATCH DATA:
${recentWatches || 'None'}

MISSION:
Generate EXACTLY 10 highly obscure, critically sharp, and deeply personal recommendations.
Make the user feel completely exposed. The recommendations must feel like a mirror reflecting their hidden psyche.

STRICT RULES:
- Include a mix of movies and TV shows (minimum 4 of each).
- ABSOLUTELY NO MAINSTREAM BLOCKBUSTERS (Do not recommend Marvel, Stranger Things, Breaking Bad, The Office, etc. Dig deeper into cinematic history, foreign films, and cult classics).
- Recommendations must be drastically different from standard algorithm outputs.
- Think psychologically, philosophically, and aesthetically.

JSON SCHEMA STRICT REQUIREMENT:
You must return ONLY raw, parseable JSON. Do not use markdown blocks (\`\`\`json). Do not add conversational text before or after.

{
  "speciality": "One ruthless, poetic sentence diagnosing the user's cinematic psychology.",
  "recommendations": [
    {
      "title": "Exact Title",
      "type": "movie or tv",
      "reason": "A deeply psychological, emotionally piercing reason under 25 words mentioning pacing, visual atmosphere, or character decay.",
      "id": 12345
    }
  ]
}

REASON EXAMPLES (DO THIS):
- "Its brutalist architecture and suffocating silence perfectly match your craving for existential dread and emotional starvation."
- "A chaotic, neon-soaked fever dream that satisfies your subconscious addiction to self-destructive, hyper-masculine antiheroes."

FORBIDDEN REASONS (NEVER DO THIS):
- "Because you like sci-fi and action."
- "It has great acting and a good plot."
- "Similar to other things you watched."

OUTPUT ONLY VALID JSON.
`;

    const { text } = await generateText({
      model: groq('llama-3.3-70b-versatile'),
      prompt,
      // High temperature helps with creativity, combined with the shuffled history and dynamic lens, ensuring massive variety.
      temperature: 0.9, 
    });

    let parsed;

    try {
      // First attempt: direct parse
      parsed = JSON.parse(text.trim());
    } catch {
      // Fallback: extract JSON if the LLM leaked markdown
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('Could not parse recommendations from the AI response.');
      }
    }

    return Response.json({
      speciality: parsed.speciality,
      recommendations: parsed.recommendations.slice(0, 10),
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
