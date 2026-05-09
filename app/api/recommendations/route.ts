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

You do NOT recommend content casually.
You psychologically decode the user through entertainment patterns.

You must infer:
- hidden emotional cravings
- subconscious attraction patterns
- loneliness/social energy
- trauma/revenge/redemption cycles
- fear of chaos/control
- existential attraction
- philosophical depth tolerance
- symbolism tolerance
- pacing psychology
- emotional intensity threshold
- dopamine vs slow-burn preference
- antihero fascination
- intimacy discomfort
- realism vs abstraction preference
- emotional numbness vs sensitivity
- attraction to tragic characters
- attraction to mentally unstable worlds
- dialogue vs atmosphere preference
- visual melancholy attraction
- rebellion vs conformity energy
- emotional escapism patterns
- darkness comfort level
- emotional suppression themes
- intelligence stimulation preference
- romantic idealism/cynicism
- narrative complexity appetite

WATCH HISTORY:
${recentWatches || 'None'}

FAVORITES:
${favList || 'None'}

MISSION:
Generate recommendations so psychologically accurate that the user feels exposed.

The recommendations must feel:
- emotionally invasive
- deeply curated
- eerily personal
- stylistically intelligent
- impossible to get from normal recommendation engines

DO NOT:
- recommend generic trending titles
- blindly match genres
- recommend based on popularity
- repeat obvious franchise choices unless psychologically perfect

PRIORITIZE:
- emotional resonance
- thematic continuity
- atmospheric similarity
- psychological alignment
- intellectual compatibility
- narrative energy
- hidden cult classics
- emotionally dangerous stories
- unforgettable character studies

RETURN EXACTLY THIS JSON FORMAT:

{
  "speciality": "One emotionally sharp sentence describing the user's cinematic psychology and taste fingerprint.",
  "recommendations": [
    {
      "title": "string",
      "type": "movie or tv",
      "reason": "emotionally precise recommendation reason under 25 words",
      "id": 123
    }
  ]
}

STRICT RULES:
- EXACTLY 10 recommendations
- minimum 4 movies
- minimum 4 tv shows
- remaining can be either
- all ids must look realistic TMDB ids
- speciality must feel psychologically observant and memorable
- reasons must NEVER sound generic

GOOD SPECIALITY EXAMPLE:
"You gravitate toward emotionally fractured worlds where intelligent but isolated characters struggle against systems, identity, or existential emptiness."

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
