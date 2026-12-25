'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { applyBrowserMetadata } from '@/lib/browser-metadata';

function resolveRouteMetadata(pathname: string) {
  if (pathname.startsWith('/favorites')) {
    return { title: 'Favorites', emoji: '❤️' };
  }
  
  if (pathname.startsWith('/ai')) {
    return { title: 'AI Discovery', emoji: '✨' };
  }

  if (pathname.startsWith('/watchlist')) {
    return { title: 'Watchlist', emoji: '🔖' };
  }

  if (pathname.startsWith('/history')) {
    return { title: 'History', emoji: '🕘' };
  }

  if (pathname.startsWith('/watched')) {
    return { title: 'Watched', emoji: '✅' };
  }

  if (pathname.startsWith('/settings')) {
    return { title: 'Settings', emoji: '⚙️' };
  }

  if (pathname.startsWith('/login')) {
    return { title: 'Login', emoji: '🔐' };
  }

  if (pathname.startsWith('/signup')) {
    return { title: 'Sign Up', emoji: '📝' };
  }

  if (pathname.startsWith('/setup') || pathname.startsWith('/api-keys')) {
    return { title: 'Setup', emoji: '🔑' };
  }

  if (pathname.startsWith('/detail/movie')) {
    return { title: 'Movie Details', emoji: '🎬' };
  }

  if (pathname.startsWith('/detail/tv')) {
    return { title: 'Show Details', emoji: '📺' };
  }

  if (pathname.startsWith('/person')) {
    return { title: 'Actor Details', emoji: '🎭' };
  }

  if (pathname.startsWith('/collection')) {
    return { title: 'Collection', emoji: '🎞️' };
  }

  if (pathname.startsWith('/player/movie')) {
    return { title: 'Movie Player', emoji: '▶️' };
  }

  if (pathname.startsWith('/player/tv')) {
    return { title: 'Show Player', emoji: '📡' };
  }

  if (pathname.startsWith('/disclaimer')) {
    return { title: 'Disclaimer', emoji: '🛡️' };
  }

  return { title: 'Home', emoji: '🍿' };
}

export default function RouteMetadata() {
  const pathname = usePathname();

  useEffect(() => {
    applyBrowserMetadata(resolveRouteMetadata(pathname));
  }, [pathname]);

  return null;
}
