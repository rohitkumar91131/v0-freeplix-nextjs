/**
 * Server-side TMDB client factory.
 * Uses TMDB_API_KEY (no NEXT_PUBLIC_ prefix) so the key is never sent to the browser.
 * Falls back to NEXT_PUBLIC_TMDB_API_KEY for backward compatibility.
 */
import { TMDBClient } from './tmdb';

export function getServerTMDBClient(): TMDBClient {
  const apiKey = process.env.TMDB_API_KEY || process.env.NEXT_PUBLIC_TMDB_API_KEY;
  if (!apiKey) {
    throw new Error(
      'TMDB API key not configured. Set TMDB_API_KEY (or NEXT_PUBLIC_TMDB_API_KEY) in your environment variables.'
    );
  }
  return new TMDBClient(apiKey);
}

export function tmdbErrorResponse(err: any) {
  const message = err?.response?.data?.status_message || err?.message || 'TMDB request failed';
  const status = err?.response?.status || 500;
  return Response.json({ error: message }, { status });
}
