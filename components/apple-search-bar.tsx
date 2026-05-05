'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Search, X, Film, Tv } from 'lucide-react';
import { getTMDBClient, TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import Image from 'next/image';

type SuggestionItem = (TMDBMovie | TMDBTVShow) & { mediaType: 'movie' | 'tv' };

/** Delay (ms) before focusing the input — gives the CSS expand animation time to start */
const FOCUS_DELAY_MS = 60;

interface AppleSearchBarProps {
  onSearchSubmit?: (query: string) => void;
}

export default function AppleSearchBar({ onSearchSubmit }: AppleSearchBarProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  const openSearch = useCallback(() => {
    setIsOpen(true);
    setTimeout(() => inputRef.current?.focus(), FOCUS_DELAY_MS);
  }, []);

  const closeSearch = useCallback(() => {
    setIsOpen(false);
    setQuery('');
    setSuggestions([]);
    setSuggestionsError(false);
  }, []);

  // Fetch suggestions with 300 ms debounce
  useEffect(() => {
    clearTimeout(debounceRef.current);
    setSuggestionsError(false);

    if (!isOpen || !query.trim()) {
      setSuggestions([]);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      const client = getTMDBClient();
      if (!client) return;

      setSuggestionsLoading(true);
      try {
        const results = await client.searchMulti(query.trim(), 'all');
        const combined: SuggestionItem[] = [
          ...results.movies.slice(0, 4).map((m) => ({ ...m, mediaType: 'movie' as const })),
          ...results.tvShows.slice(0, 4).map((t) => ({ ...t, mediaType: 'tv' as const })),
        ].slice(0, 7);
        setSuggestions(combined);
      } catch {
        setSuggestions([]);
        setSuggestionsError(true);
      } finally {
        setSuggestionsLoading(false);
      }
    }, 300);

    return () => clearTimeout(debounceRef.current);
  }, [query, isOpen]);

  // Close on Escape key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSearch();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    if (onSearchSubmit) {
      onSearchSubmit(trimmed);
    } else {
      router.push(`/?q=${encodeURIComponent(trimmed)}`);
    }
    closeSearch();
  };

  const handleSuggestionClick = (item: SuggestionItem) => {
    router.push(`/detail/${item.mediaType}/${item.id}`);
    closeSearch();
  };

  const tmdbClient = getTMDBClient();
  const showDropdown =
    isOpen &&
    (suggestions.length > 0 || suggestionsLoading || suggestionsError) &&
    query.trim().length > 0;

  return (
    <>
      {/* ── Frosted glass backdrop overlay ────────────────── */}
      {isOpen && (
        <div
          className="apple-overlay-enter fixed inset-0 z-40 bg-black/50"
          style={{ backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
          onClick={closeSearch}
          aria-hidden="true"
        />
      )}

      {/* ── Search container ───────────────────────────────── */}
      <div
        ref={containerRef}
        className={`relative z-50 transition-all duration-300 ease-out ${
          isOpen ? 'flex-1 min-w-0' : 'flex-none'
        }`}
      >
        {!isOpen ? (
          /* Collapsed state: magnifying glass icon button */
          <button
            onClick={openSearch}
            aria-label="Open search"
            className="w-9 h-9 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-all duration-200"
          >
            <Search className="w-[18px] h-[18px]" strokeWidth={1.75} />
          </button>
        ) : (
          /* Expanded state: full frosted-glass input */
          <form onSubmit={handleSubmit} className="apple-search-enter">
            <div
              className="flex items-center gap-2.5 rounded-2xl px-3.5 py-2 border border-white/15 shadow-lg"
              style={{
                background: 'rgba(255,255,255,0.10)',
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
              }}
            >
              <Search className="w-4 h-4 text-white/50 shrink-0" strokeWidth={1.75} />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search movies, shows…"
                className="flex-1 bg-transparent text-white text-sm placeholder-white/40 outline-none min-w-0"
                autoComplete="off"
                spellCheck={false}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="flex-none text-white/40 hover:text-white/70 transition-colors"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={2} />
                </button>
              )}
              <button
                type="button"
                onClick={closeSearch}
                className="flex-none text-sm font-medium hover:opacity-80 transition-opacity pl-1"
                style={{ color: 'var(--apple-blue)' }}
              >
                Cancel
              </button>
            </div>

            {/* ── Suggestions dropdown ─────────────────────── */}
            {showDropdown && (
              <div
                className="apple-suggestions-enter absolute top-full left-0 right-0 mt-2 rounded-2xl border border-white/10 shadow-2xl overflow-hidden"
                style={{
                  background: 'rgba(28,28,30,0.96)',
                  backdropFilter: 'blur(40px)',
                  WebkitBackdropFilter: 'blur(40px)',
                  zIndex: 60,
                }}
              >
                {suggestionsLoading && (
                  <div className="flex items-center gap-2 px-4 py-3 text-white/40 text-sm">
                    <div className="w-3.5 h-3.5 border-2 border-white/20 border-t-blue-400 rounded-full animate-spin" />
                    Searching…
                  </div>
                )}
                {!suggestionsLoading && suggestionsError && (
                  <div className="px-4 py-3 text-white/40 text-sm">
                    Could not load suggestions. Press Enter to search.
                  </div>
                )}
                {!suggestionsLoading && !suggestionsError &&
                  suggestions.map((item, idx) => {
                    const title = 'title' in item ? item.title : item.name;
                    const year =
                      'release_date' in item
                        ? item.release_date?.slice(0, 4)
                        : item.first_air_date?.slice(0, 4);
                    const imageUrl = tmdbClient?.getImageUrl(item.poster_path, 'w92');

                    return (
                      <button
                        key={`${item.mediaType}-${item.id}`}
                        type="button"
                        className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/6 transition-colors text-left group"
                        style={{
                          borderTop: idx > 0 ? '1px solid rgba(255,255,255,0.06)' : 'none',
                        }}
                        onClick={() => handleSuggestionClick(item)}
                      >
                        {/* Poster thumbnail */}
                        <div className="flex-none w-8 h-12 rounded-lg overflow-hidden bg-white/10 shrink-0">
                          {imageUrl ? (
                            <Image
                              src={imageUrl}
                              alt={title}
                              width={32}
                              height={48}
                              className="object-cover w-full h-full"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-white/20">
                              {item.mediaType === 'movie' ? (
                                <Film className="w-4 h-4" strokeWidth={1.5} />
                              ) : (
                                <Tv className="w-4 h-4" strokeWidth={1.5} />
                              )}
                            </div>
                          )}
                        </div>

                        {/* Text */}
                        <div className="flex-1 min-w-0">
                          <p className="text-white text-sm font-medium truncate group-hover:text-blue-400 transition-colors">
                            {title}
                          </p>
                          <p className="text-white/40 text-xs mt-0.5 flex items-center gap-1.5">
                            <span>{item.mediaType === 'movie' ? 'Movie' : 'TV Show'}</span>
                            {year && (
                              <>
                                <span className="opacity-40">·</span>
                                <span>{year}</span>
                              </>
                            )}
                            <span className="opacity-40">·</span>
                            <span>★ {item.vote_average.toFixed(1)}</span>
                          </p>
                        </div>

                        {/* Type pill */}
                        <span
                          className="flex-none text-[10px] font-semibold px-2 py-0.5 rounded-full"
                          style={{
                            background:
                              item.mediaType === 'movie'
                                ? 'rgba(0,122,255,0.18)'
                                : 'rgba(175,82,222,0.18)',
                            color:
                              item.mediaType === 'movie' ? 'var(--apple-blue)' : '#AF52DE',
                          }}
                        >
                          {item.mediaType === 'movie' ? 'Film' : 'Series'}
                        </span>
                      </button>
                    );
                  })}
              </div>
            )}
          </form>
        )}
      </div>
    </>
  );
}
