'use client';

import React, { createContext, useContext, useMemo, type CSSProperties, type ReactNode } from 'react';
import { themeStyle, type MovieTheme } from '@/lib/movie-theme/types';

export interface MovieThemeContextValue {
  theme: MovieTheme | null;
  style: CSSProperties;
  isActive: boolean;
}

const DEFAULT_CONTEXT: MovieThemeContextValue = {
  theme: null,
  style: {},
  isActive: false,
};

const MovieThemeContext = createContext<MovieThemeContextValue>(DEFAULT_CONTEXT);

export function useMovieTheme(): MovieThemeContextValue {
  return useContext(MovieThemeContext);
}

interface MovieThemeScopeProps {
  theme: MovieTheme | null;
  className?: string;
  children: ReactNode;
}

/**
 * Applies a movie/TV's derived palette exclusively to its wrapped subtree via
 * scoped CSS custom properties and React context (for Radix portals).
 * When `theme` is null, no marker attribute or inline variables are attached.
 */
export function MovieThemeScope({ theme, className, children }: MovieThemeScopeProps) {
  const value = useMemo<MovieThemeContextValue>(() => {
    if (!theme) return DEFAULT_CONTEXT;
    return {
      theme,
      style: themeStyle(theme),
      isActive: true,
    };
  }, [theme]);

  return (
    <MovieThemeContext.Provider value={value}>
      <div
        data-movie-theme={value.isActive ? 'active' : undefined}
        style={value.isActive ? value.style : undefined}
        className={className}
      >
        {children}
      </div>
    </MovieThemeContext.Provider>
  );
}
