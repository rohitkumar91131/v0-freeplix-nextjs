import 'package:google_generative_ai/google_generative_ai.dart';

class AIService {
  static const String _apiKey = 'YOUR_GOOGLE_AI_API_KEY'; // Replace with actual key
  late GenerativeModel _model;

  AIService() {
    _model = GenerativeModel(model: 'gemini-pro', apiKey: _apiKey);
  }

  Future<String> getMovieRecommendation(
    List<String> favoriteMovies,
    String? genre,
  ) async {
    try {
      final prompt = '''
Based on these favorite movies: ${favoriteMovies.join(', ')}
${genre != null ? 'and preference for $genre genre' : ''}
Suggest a movie recommendation in one sentence. Be concise.
      ''';

      final content = [Content.text(prompt)];
      final response = await _model.generateContent(content);

      print('[v0] AI Recommendation generated');
      return response.text ?? 'Unable to generate recommendation';
    } catch (e) {
      print('[v0] Error getting AI recommendation: $e');
      return 'Could not fetch recommendation at this time';
    }
  }

  Future<String> getMovieAnalysis(String movieTitle, String description) async {
    try {
      final prompt = '''
Analyze this movie briefly:
Title: $movieTitle
Description: $description

Provide a one-sentence insight about why someone might enjoy this movie.
      ''';

      final content = [Content.text(prompt)];
      final response = await _model.generateContent(content);

      print('[v0] Movie analysis generated');
      return response.text ?? 'Unable to analyze';
    } catch (e) {
      print('[v0] Error analyzing movie: $e');
      return 'Could not fetch analysis';
    }
  }

  Future<List<String>> getGenreRecommendations(String userPreferences) async {
    try {
      final prompt = '''
Based on user preferences: $userPreferences
Suggest 5 movie genres that might interest them.
Return only genre names separated by commas, no extra text.
      ''';

      final content = [Content.text(prompt)];
      final response = await _model.generateContent(content);

      final genres = response.text?.split(',').map((g) => g.trim()).toList() ?? [];
      print('[v0] Genre recommendations generated');
      return genres;
    } catch (e) {
      print('[v0] Error getting genre recommendations: $e');
      return [];
    }
  }
}
