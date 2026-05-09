import { generateText } from 'ai';
import { createGroq } from '@ai-sdk/groq';

export async function POST(request: Request) {
  try {
    const { watchHistory, favorites } = await request.json();

    if (!process.env.GROQ_API_KEY) {
      return Response.json(
        { error: 'GROQ_API_KEY is not configured' },
        { status: 500 }
      );
    }

    const groq = createGroq({
      apiKey: process.env.GROQ_API_KEY,
    });

    const recentWatches = watchHistory
      .slice(0, 12)
      .map((item: any) => item.title)
      .join(', ');

    const favList = favorites
      .slice(0, 12)
      .map((item: any) => item.title)
      .join(', ');

    const prompt = `
You are a hyper-intelligent cinematic behavioral analyst.

Your job is NOT to recommend random popular content.
Your job is to psychologically profile the user through their watch history and favorite titles like an elite intelligence analyst.

You must detect:
- emotional addictions
- subconscious attraction patterns
- philosophical interests
- pacing tolerance
- narrative complexity preference
- loneliness/social themes
- chaos vs order preference
- realism vs abstraction
- trauma/revenge/redemption patterns
- intelligence stimulation level
- dialogue-heavy vs visual storytelling preference
- dark psychology attraction
- existential themes
- romantic energy
- nihilism/optimism balance
- antihero fascination
- symbolic storytelling tolerance
- surrealism acceptance
- masculinity/femininity energy in storytelling
- comfort-content patterns
- dopamine pacing patterns
- hidden genre overlap
- aesthetic attraction
- rebellion/conformity themes
- emotional intensity threshold

WATCH HISTORY:
${recentWatches || 'None'}

FAVORITES:
${favList || 'None'}

MISSION:
Generate EXACTLY 10 recommendations that feel disturbingly accurate and deeply personal.

The recommendations should feel like:
"This AI understands my brain better than my friends."

STRICT RULES:
- Include BOTH movies and TV shows
- Minimum 4 movies
- Minimum 4 TV shows
- Remaining 2 can be either
- Avoid surface-level recommendations
- Avoid repetitive franchises unless truly perfect
- Include hidden gems when appropriate
- Prioritize emotional and psychological resonance
- Recommendations should evolve naturally from the user's taste profile
- Think in terms of psychological continuity, not genre similarity

FOR EACH ITEM RETURN:
- title
- type ("movie" or "tv")
- reason
- id

REASON RULES:
- Sound intelligent and emotionally precise
- Mention psychological/thematic connections
- Mention atmosphere, pacing, emotional tone, or narrative style
- Keep under 25 words
- No generic phrases like:
  - "because you like sci-fi"
  - "great acting"
  - "popular series"

GOOD EXAMPLE:
{
  "title": "Mr. Robot",
  "type": "tv",
  "reason": "Its paranoid atmosphere, fractured identity themes, and emotionally isolated protagonist align with your attraction to psychologically unstable worlds.",
  "id": 62560
}

RETURN ONLY PURE VALID JSON ARRAY.
NO MARKDOWN.
NO EXPLANATION.
NO EXTRA TEXT.
`;

    const { text } = await generateText({
      model: groq('llama-3.3-70b-versatile'),
      prompt,
      temperature: 1,
    });

    let recommendations;

    try {
      recommendations = JSON.parse(text);
    } catch {
      const jsonMatch = text.match(/\[[\s\S]*\]/);

      if (jsonMatch) {
        recommendations = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('Could not parse recommendations');
      }
    }

    return Response.json({
      recommendations: recommendations.slice(0, 10),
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
