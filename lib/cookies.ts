// Cookie utility functions for client-side use
export function setCookie(name: string, value: string, days: number = 1) {
  const date = new Date();
  date.setTime(date.getTime() + days * 24 * 60 * 60 * 1000);
  const expires = `expires=${date.toUTCString()}`;
  document.cookie = `${name}=${encodeURIComponent(value)}; ${expires}; path=/`;
}

export function getCookie(name: string): string | null {
  const nameEQ = `${name}=`;
  const cookies = document.cookie.split(';');
  for (let cookie of cookies) {
    cookie = cookie.trim();
    if (cookie.indexOf(nameEQ) === 0) {
      return decodeURIComponent(cookie.substring(nameEQ.length));
    }
  }
  return null;
}

export function deleteCookie(name: string) {
  setCookie(name, '', -1);
}

// Groq recommendations cache
interface CachedRecommendation {
  recommendations: Array<{
    id: number;
    title: string;
    type: 'movie' | 'tv';
    reason: string;
  }>;
  timestamp: number;
}

const RECOMMENDATIONS_CACHE_KEY = 'groq_recommendations_cache';
const RECOMMENDATIONS_EXPIRY_HOURS = 24;

export function setCachedRecommendations(data: CachedRecommendation['recommendations']) {
  const cached: CachedRecommendation = {
    recommendations: data,
    timestamp: Date.now(),
  };
  setCookie(RECOMMENDATIONS_CACHE_KEY, JSON.stringify(cached), RECOMMENDATIONS_EXPIRY_HOURS / 24);
}

export function getCachedRecommendations(): Array<{
  id: number;
  title: string;
  type: 'movie' | 'tv';
  reason: string;
}> | null {
  const cached = getCookie(RECOMMENDATIONS_CACHE_KEY);
  if (!cached) return null;

  try {
    const data: CachedRecommendation = JSON.parse(cached);
    const age = (Date.now() - data.timestamp) / (1000 * 60 * 60); // hours
    if (age > RECOMMENDATIONS_EXPIRY_HOURS) {
      deleteCookie(RECOMMENDATIONS_CACHE_KEY);
      return null;
    }
    return data.recommendations.slice(0, 10); // limit to 10 items
  } catch {
    return null;
  }
}

// Watch position tracking for series
interface WatchPosition {
  season: number;
  episode: number;
}

export function setWatchPosition(itemId: number, position: WatchPosition) {
  const key = `watch_position_${itemId}`;
  setCookie(key, JSON.stringify(position), 365); // 1 year
}

export function getWatchPosition(itemId: number): WatchPosition | null {
  const key = `watch_position_${itemId}`;
  const data = getCookie(key);
  if (!data) return null;

  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

export function deleteWatchPosition(itemId: number) {
  const key = `watch_position_${itemId}`;
  deleteCookie(key);
}
