'use client';

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  forwardRef,
  useImperativeHandle,
} from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Search, X, Film, Tv, History, Trash2, User } from '@/components/icons';
import type { TMDBMovie, TMDBTVShow, TMDBPersonSummary } from '@/lib/tmdb';
import Image from 'next/image';
import gsap from 'gsap';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { fetchSearch } from '@/lib/api';
import { getTMDBImageUrl } from '@/lib/tmdb-image';

type SuggestionItem =
  | (TMDBMovie & { mediaType: 'movie' })
  | (TMDBTVShow & { mediaType: 'tv' })
  | (TMDBPersonSummary & { mediaType: 'person' });

export interface AppleSearchBarHandle {
  openSearch: () => void;
  closeSearch: () => void;
  isOpen: boolean;
}

interface AppleSearchBarProps {
  onSearchSubmit?: (query: string) => void;
  onOpenChange?: (isOpen: boolean) => void;
  /** Refs to elements in the parent (logo, nav links) that should fade out when search opens */
  logoRef?: React.RefObject<HTMLElement | null>;
  navLinksRef?: React.RefObject<HTMLElement | null>;
  /** Overlay element ref so this component can drive it */
  overlayRef?: React.RefObject<HTMLDivElement | null>;
}

const AppleSearchBar = forwardRef<AppleSearchBarHandle, AppleSearchBarProps>(
  function AppleSearchBar({ onSearchSubmit, onOpenChange, logoRef, navLinksRef, overlayRef }, ref) {
    const router = useRouter();
    const { searchHistory, addSearchHistory, removeSearchHistory, clearSearchHistory } = useBackendActions();
    const [isOpen, setIsOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
    const [suggestionsLoading, setSuggestionsLoading] = useState(false);
    const [suggestionsError, setSuggestionsError] = useState(false);

    const inputRef = useRef<HTMLInputElement>(null);
    const formRef = useRef<HTMLFormElement>(null);
    const searchIconBtnRef = useRef<HTMLButtonElement>(null);
    const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);
    const timelineRef = useRef<gsap.core.Timeline | null>(null);
    // track whether the search is open to avoid double-calls
    const isOpenRef = useRef(false);

    // ── Build & play the open GSAP timeline ───────────────────────
    const openSearch = useCallback(() => {
      if (isOpenRef.current) return;
      isOpenRef.current = true;
      setIsOpen(true);
      onOpenChange?.(true);

      // Kill any in-progress timeline
      timelineRef.current?.kill();

      const tl = gsap.timeline({
        defaults: { ease: 'power4.inOut' },
        onComplete: () => {
          inputRef.current?.focus();
        },
      });
      timelineRef.current = tl;

      // Seq 1: fade out logo + nav links
      const fadeTargets: HTMLElement[] = [];
      if (logoRef?.current) fadeTargets.push(logoRef.current);
      if (navLinksRef?.current) fadeTargets.push(navLinksRef.current);
      if (fadeTargets.length) {
        tl.to(fadeTargets, { opacity: 0, y: -6, duration: 0.22, stagger: 0.04 });
      }

      // Seq 2 (overlap): search icon fades out, form fades/expands in
      tl.to(searchIconBtnRef.current, { opacity: 0, scale: 0.8, duration: 0.18 }, '-=0.1');
      // The form is rendered only when isOpen=true; we animate it in next tick via useEffect

      // Seq 3 (overlap): fade in blur overlay
      if (overlayRef?.current) {
        gsap.set(overlayRef.current, { display: 'block', opacity: 0 });
        tl.to(overlayRef.current, { opacity: 1, duration: 0.28 }, '-=0.15');
      }
    }, [logoRef, navLinksRef, overlayRef, onOpenChange]);

    // Animate the form in after it mounts
    useEffect(() => {
      if (isOpen && formRef.current) {
        gsap.fromTo(
          formRef.current,
          { opacity: 0, scaleX: 0.85, transformOrigin: 'right center' },
          { opacity: 1, scaleX: 1, duration: 0.32, ease: 'power4.inOut' }
        );
      }
    }, [isOpen]);

    // ── Build & play the close GSAP timeline ──────────────────────
    const closeSearch = useCallback(() => {
      if (!isOpenRef.current) return;
      onOpenChange?.(false);

      timelineRef.current?.kill();

      const tl = gsap.timeline({
        defaults: { ease: 'power4.inOut' },
        onComplete: () => {
          isOpenRef.current = false;
          setIsOpen(false);
          setQuery('');
          setSuggestions([]);
          setSuggestionsError(false);
          // restore logo/nav visibility instantly (GSAP cleaned up)
          if (logoRef?.current) gsap.set(logoRef.current, { opacity: 1, y: 0 });
          if (navLinksRef?.current) gsap.set(navLinksRef.current, { opacity: 1, y: 0 });
          if (searchIconBtnRef.current) gsap.set(searchIconBtnRef.current, { opacity: 1, scale: 1 });
          if (overlayRef?.current) gsap.set(overlayRef.current, { display: 'none', opacity: 0 });
        },
      });
      timelineRef.current = tl;

      // Shrink the form first
      if (formRef.current) {
        tl.to(formRef.current, { opacity: 0, scaleX: 0.85, transformOrigin: 'right center', duration: 0.22 });
      }

      // Fade out overlay
      if (overlayRef?.current) {
        tl.to(overlayRef.current, { opacity: 0, duration: 0.2 }, '-=0.1');
      }

      // Fade logo + nav back in
      const fadeTargets: HTMLElement[] = [];
      if (logoRef?.current) fadeTargets.push(logoRef.current);
      if (navLinksRef?.current) fadeTargets.push(navLinksRef.current);
      if (fadeTargets.length) {
        tl.to(fadeTargets, { opacity: 1, y: 0, duration: 0.24, stagger: 0.05 }, '-=0.05');
      }
    }, [logoRef, navLinksRef, overlayRef, onOpenChange]);

    // Expose handle to parent
    useImperativeHandle(ref, () => ({ openSearch, closeSearch, isOpen }), [openSearch, closeSearch, isOpen]);

    // Fetch suggestions with 300 ms debounce
    useEffect(() => {
      clearTimeout(debounceRef.current);
      setSuggestionsError(false);
      if (!isOpen || !query.trim()) {
        setSuggestions([]);
        return;
      }
      debounceRef.current = setTimeout(async () => {
        setSuggestionsLoading(true);
        try {
          const results = await fetchSearch(query.trim(), 'all');
          const combined: SuggestionItem[] = [
            ...(results.people ?? []).slice(0, 2).map((p) => ({ ...p, mediaType: 'person' as const })),
            ...results.movies.slice(0, 3).map((m) => ({ ...m, mediaType: 'movie' as const })),
            ...results.tvShows.slice(0, 3).map((t) => ({ ...t, mediaType: 'tv' as const })),
          ].slice(0, 8);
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

    // Close on Escape
    useEffect(() => {
      const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeSearch(); };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [closeSearch]);

    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = query.trim();
      if (!trimmed) return;
      addSearchHistory(trimmed);
      if (onSearchSubmit) onSearchSubmit(trimmed);
      else router.push(`/?q=${encodeURIComponent(trimmed)}`);
      closeSearch();
    };

    const handleSuggestionClick = () => {
      closeSearch();
    };

    const showDropdown =
      isOpen &&
      (suggestions.length > 0 || suggestionsLoading || suggestionsError) &&
      query.trim().length > 0;
    const showHistoryDropdown = isOpen && !query.trim() && searchHistory.length > 0;

    return (
      /* Search container — grows into available space when open */
      <div className={`relative z-50 ${isOpen ? 'flex-1 min-w-0' : 'flex-none'}`}>
        {/* Collapsed: magnifying-glass icon button */}
        <button
          ref={searchIconBtnRef}
          onClick={openSearch}
          aria-label="Open search"
          className={`w-9 h-9 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors ${isOpen ? 'pointer-events-none absolute' : ''}`}
        >
          <Search className="w-[18px] h-[18px]" strokeWidth={1.75} />
        </button>

        {/* Expanded: full frosted-glass input */}
        {isOpen && (
          <>
          <form ref={formRef} onSubmit={handleSubmit}>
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
                placeholder="Search movies, shows, actors…"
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
          </form>

          {/* Suggestions dropdown — outside form so GSAP form-opacity doesn't hide it */}
          {showDropdown && (
              <div
                className="absolute top-full left-0 right-0 mt-2 rounded-2xl shadow-2xl overflow-hidden"
                style={{
                  background: 'rgba(22,22,24,0.97)',
                  backdropFilter: 'blur(40px)',
                  WebkitBackdropFilter: 'blur(40px)',
                  border: '1px solid rgba(255,255,255,0.08)',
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
                {!suggestionsLoading &&
                  !suggestionsError &&
                  suggestions.map((item, idx) => {
                    const isPerson = item.mediaType === 'person';
                    const title = isPerson
                      ? item.name
                      : item.mediaType === 'movie'
                        ? item.title
                        : item.name;
                    const year = isPerson
                      ? item.known_for_department || 'Actor'
                      : item.mediaType === 'movie'
                        ? item.release_date?.slice(0, 4)
                        : item.first_air_date?.slice(0, 4);
                    const imageUrl = getTMDBImageUrl(
                      isPerson ? item.profile_path : item.poster_path,
                      'w342'
                    );
                    const href = isPerson
                      ? `/person/${item.id}`
                      : `/detail/${item.mediaType}/${item.id}`;
                    return (
                      <Link
                        key={`${item.mediaType}-${item.id}`}
                        href={href}
                        className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/6 transition-colors text-left group"
                        style={{
                          borderTop: idx > 0 ? '1px solid rgba(255,255,255,0.06)' : 'none',
                        }}
                        onClick={handleSuggestionClick}
                      >
                        <div className={`flex-none w-8 ${isPerson ? 'h-8 rounded-full' : 'h-12 rounded-lg'} overflow-hidden bg-white/10 shrink-0`}>
                          {imageUrl ? (
                            <Image
                              src={imageUrl}
                              alt={title}
                              width={32}
                              height={isPerson ? 32 : 48}
                              className="object-cover w-full h-full"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-white/20">
                              {isPerson ? (
                                <User className="w-4 h-4" strokeWidth={1.5} />
                              ) : item.mediaType === 'movie' ? (
                                <Film className="w-4 h-4" strokeWidth={1.5} />
                              ) : (
                                <Tv className="w-4 h-4" strokeWidth={1.5} />
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-white text-sm font-medium truncate group-hover:text-blue-400 transition-colors">
                            {title}
                          </p>
                          <p className="text-white/40 text-xs mt-0.5 flex items-center gap-1.5">
                            <span>
                              {isPerson ? 'Person' : item.mediaType === 'movie' ? 'Movie' : 'TV Show'}
                            </span>
                            {year && (
                              <>
                                <span className="opacity-40">·</span>
                                <span>{year}</span>
                              </>
                            )}
                            {!isPerson && (
                              <>
                                <span className="opacity-40">·</span>
                                <span>★ {item.vote_average.toFixed(1)}</span>
                              </>
                            )}
                          </p>
                        </div>
                        <span
                          className="flex-none text-[10px] font-semibold px-2 py-0.5 rounded-full"
                          style={{
                            background: isPerson
                              ? 'rgba(52,199,89,0.18)'
                              : item.mediaType === 'movie'
                                ? 'rgba(0,122,255,0.18)'
                                : 'rgba(175,82,222,0.18)',
                            color: isPerson
                              ? '#34C759'
                              : item.mediaType === 'movie'
                                ? 'var(--apple-blue)'
                                : '#AF52DE',
                          }}
                        >
                          {isPerson ? 'Actor' : item.mediaType === 'movie' ? 'Film' : 'Series'}
                        </span>
                      </Link>
                    );
                  })}
              </div>
            )}

            {showHistoryDropdown && (
              <div
                className="absolute top-full left-0 right-0 mt-2 rounded-2xl shadow-2xl overflow-hidden"
                style={{
                  background: 'rgba(22,22,24,0.97)',
                  backdropFilter: 'blur(40px)',
                  WebkitBackdropFilter: 'blur(40px)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  zIndex: 60,
                }}
              >
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
                  <div className="text-white/60 text-xs font-medium">Recent searches</div>
                  <button
                    type="button"
                    onClick={clearSearchHistory}
                    className="text-white/45 hover:text-white/80 text-xs"
                  >
                    Clear all
                  </button>
                </div>
                {searchHistory.map((item, idx) => (
                  <div
                    key={`${item.query}-${idx}`}
                    className="flex items-center border-t border-white/6 first:border-t-0"
                  >
                    <button
                      type="button"
                      className="flex-1 flex items-center gap-2.5 px-4 py-2.5 hover:bg-white/6 transition-colors text-left"
                      onClick={() => {
                        addSearchHistory(item.query);
                        if (onSearchSubmit) onSearchSubmit(item.query);
                        else router.push(`/?q=${encodeURIComponent(item.query)}`);
                        closeSearch();
                      }}
                    >
                      <History className="w-3.5 h-3.5 text-white/35 shrink-0" />
                      <span className="text-sm text-white/80 truncate">{item.query}</span>
                    </button>
                    <button
                      type="button"
                      className="px-3 text-white/35 hover:text-red-400"
                      onClick={() => removeSearchHistory(item.query)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    );
  }
);

export default AppleSearchBar;
