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

    // Build a prompt based on watch history and favorites
    const recentWatches = watchHistory.slice(0, 5).map((item: any) => item.title).join(', ');
    const favList = favorites.slice(0, 5).map((item: any) => item.title).join(', ');

    const prompt = `Based on the following watch history and favorite movies/TV shows, recommend 10 titles that the user might enjoy. The list must include BOTH movies and TV shows — include at least 4 movies and at least 4 TV shows; the remaining 2 can be either type. Provide recommendations in JSON format.

Watch History (recent): ${recentWatches || 'None'}
Favorites: ${favList || 'None'}

Return a JSON array with exactly 10 recommendations. Each item should have:
- title (string): the movie or TV show title
- type (string): "movie" or "tv"
- reason (string): brief reason why they'd like it
- id (number): a realistic TMDB ID (for movies between 1-100000, for TV between 1-50000)

Example format:
[
  {"title": "Inception", "type": "movie", "reason": "Mind-bending sci-fi like your watches", "id": 27205},
  {"title": "Dark", "type": "tv", "reason": "Complex thriller similar to your favorites", "id": 70523},
  ...
]

Respond ONLY with the JSON array, no additional text.`;

    const { text } = await generateText({
      model: groq('llama-3.3-70b-versatile'),
      prompt,
      temperature: 0.7,
    });

    // Parse the JSON response
    let recommendations;
    try {
      recommendations = JSON.parse(text);
    } catch {
      // If parsing fails, try to extract JSON from the text
      const jsonMatch = text.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        recommendations = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('Could not parse recommendations');
      }
    }

    return Response.json({
      recommendations: recommendations.slice(0, 10), // limit to 10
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
