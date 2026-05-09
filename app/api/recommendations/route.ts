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

    const combinedHistory = [...watchHistory, ...favorites];

    const recentWatches = combinedHistory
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
}
`;
      })
      .join('\n');

    const prompt = `
You are a hyper-intelligent cinematic behavioral analyst.

Your task is NOT normal recommendation.
You psychologically decode the user's mind through their movie and TV watching behavior.

You must deeply infer:
- emotional addictions
- subconscious attraction patterns
- loneliness/social energy
- philosophical attraction
- existential curiosity
- trauma/revenge/redemption fascination
- emotional suppression
- antihero attraction
- symbolic storytelling tolerance
- realism vs surrealism preference
- emotional chaos tolerance
- darkness comfort level
- pacing psychology
- intelligence stimulation needs
- masculinity/femininity storytelling energy
- romantic idealism/cynicism
- visual atmosphere preference
- nihilism vs hope balance
- emotional vulnerability patterns
- narrative complexity appetite
- hidden genre crossover attraction
- rebellion/conformity energy
- emotionally unsafe storytelling attraction
- dialogue-heavy vs atmospheric preference

USER WATCH DATA:
${recentWatches || 'None'}

MISSION:
Generate EXACTLY 10 recommendations that feel frighteningly accurate and emotionally personal.

The recommendations should feel like:
"This system understands my psychology better than I do."

STRICT RULES:
- Include BOTH movies and TV shows
- Minimum 4 movies
- Minimum 4 TV shows
- Remaining 2 can be either
- Avoid generic trending recommendations
- Avoid shallow genre matching
- Include hidden gems if psychologically aligned
- Prioritize emotional resonance over popularity
- Recommendations should feel naturally evolved from the user's psyche
- Think psychologically, not commercially

RETURN EXACTLY THIS JSON FORMAT:

{
  "speciality": "One sharp sentence describing the user's cinematic psychology.",
  "recommendations": [
    {
      "title": "string",
      "type": "movie or tv",
      "reason": "psychologically precise reason under 25 words",
      "id": 123
    }
  ]
}

REASON RULES:
- Mention atmosphere, emotional energy, themes, pacing, or character psychology
- Sound emotionally intelligent
- Never sound generic
- Never say:
  - "because you like sci-fi"
  - "great acting"
  - "popular show"

GOOD EXAMPLE:
{
  "title": "True Detective",
  "type": "tv",
  "reason": "Its philosophical despair, haunted masculinity, and psychologically decaying atmosphere align with your attraction to existential darkness.",
  "id": 46648
}

RETURN ONLY PURE VALID JSON.
NO MARKDOWN.
NO EXTRA TEXT.
`;

    const { text } = await generateText({
      model: groq('llama-3.3-70b-versatile'),
      prompt,
      temperature: 1,
    });

    let parsed;

    try {
      parsed = JSON.parse(text);
    } catch {
      const jsonMatch = text.match(/\{[\s\S]*\}/);

      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('Could not parse recommendations');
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
