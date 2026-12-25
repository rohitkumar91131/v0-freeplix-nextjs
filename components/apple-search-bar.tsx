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
import { Search, X, Film, Tv, History, Trash2, User, Star } from '@/components/icons';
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
    const panelRef = useRef<HTMLDivElement>(null);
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
        defaults: { ease: 'power3.out' },
        onComplete: () => {
          inputRef.current?.focus({ preventScroll: true });
        },
      });
      timelineRef.current = tl;

      // Seq 1: fade out logo + nav links
      const fadeTargets: HTMLElement[] = [];
      if (logoRef?.current) fadeTargets.push(logoRef.current);
      if (navLinksRef?.current) fadeTargets.push(navLinksRef.current);
      if (fadeTargets.length) {
        tl.to(fadeTargets, { opacity: 0, y: -6, duration: 0.2, stagger: 0.03 });
      }

      // Seq 2 (overlap): search icon fades out
      if (searchIconBtnRef.current) {
        tl.to(searchIconBtnRef.current, { opacity: 0, scale: 0.85, duration: 0.16 }, '-=0.12');
      }

      // Seq 3 (overlap): fade in blur overlay
      if (overlayRef?.current) {
        gsap.set(overlayRef.current, { display: 'block', opacity: 0 });
        tl.to(overlayRef.current, { opacity: 1, duration: 0.24 }, '-=0.14');
      }
    }, [logoRef, navLinksRef, overlayRef, onOpenChange]);

    // Animate the expanded search panel in and focus the input immediately on mount
    useEffect(() => {
      if (!isOpen) return;
      inputRef.current?.focus({ preventScroll: true });
      if (panelRef.current) {
        gsap.fromTo(
          panelRef.current,
          { opacity: 0, y: -6, scale: 0.98 },
          { opacity: 1, y: 0, scale: 1, duration: 0.24, ease: 'power3.out', clearProps: 'transform' }
        );
      }
    }, [isOpen]);

    // ── Build & play the close GSAP timeline ──────────────────────
    const closeSearch = useCallback(() => {
      if (!isOpenRef.current) return;
      onOpenChange?.(false);

      timelineRef.current?.kill();

      const tl = gsap.timeline({
        defaults: { ease: 'power3.inOut' },
        onComplete: () => {
          isOpenRef.current = false;
          setIsOpen(false);
          setQuery('');
          setSuggestions([]);
          setSuggestionsError(false);
          // restore logo/nav visibility cleanly (clear GSAP inline styles)
          if (logoRef?.current) gsap.set(logoRef.current, { clearProps: 'transform,opacity' });
          if (navLinksRef?.current) gsap.set(navLinksRef.current, { clearProps: 'transform,opacity' });
          if (searchIconBtnRef.current) gsap.set(searchIconBtnRef.current, { clearProps: 'transform,opacity' });
          if (overlayRef?.current) gsap.set(overlayRef.current, { display: 'none', opacity: 0 });
        },
      });
      timelineRef.current = tl;

      // Fade out the search bar + dropdown together
      if (panelRef.current) {
        tl.to(panelRef.current, { opacity: 0, y: -4, scale: 0.98, duration: 0.18 });
      }

      // Fade out overlay
      if (overlayRef?.current) {
        tl.to(overlayRef.current, { opacity: 0, duration: 0.18 }, '-=0.1');
      }

      // Fade logo + nav + icon back in
      const fadeTargets: HTMLElement[] = [];
      if (logoRef?.current) fadeTargets.push(logoRef.current);
      if (searchIconBtnRef.current) fadeTargets.push(searchIconBtnRef.current);
      if (navLinksRef?.current) fadeTargets.push(navLinksRef.current);
      if (fadeTargets.length) {
        tl.to(fadeTargets, { opacity: 1, y: 0, scale: 1, duration: 0.22, stagger: 0.03 }, '-=0.06');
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
      <>
        {/* Collapsed: magnifying-glass icon button (stays in header flow so header height never jumps) */}
        <button
          ref={searchIconBtnRef}
          type="button"
          onClick={openSearch}
          aria-label="Open search"
          className={`w-9 h-9 rounded-full flex items-center justify-center flex-none bg-white/[0.06] border border-white/10 text-white/75 hover:text-white hover:bg-white/12 transition-colors ${isOpen ? 'pointer-events-none' : ''}`}
        >
          <Search className="w-[17px] h-[17px]" strokeWidth={1.75} />
        </button>

        {/* Expanded: full-width overlay anchored to the relative header container */}
        {isOpen && (
          <div className="absolute inset-x-3 sm:inset-x-4 top-1/2 -translate-y-1/2 z-50">
            <div ref={panelRef} className="relative w-full max-w-2xl mx-auto">
              <form onSubmit={handleSubmit}>
                <div
                  className="flex items-center gap-2 sm:gap-2.5 rounded-2xl px-3 sm:px-3.5 py-2 border border-white/15 shadow-lg bg-[#1c1c1e]/95 sm:bg-white/10 sm:backdrop-blur-xl"
                >
                  <Search className="w-4 h-4 text-white/50 shrink-0" strokeWidth={1.75} />
                  <input
                    ref={inputRef}
                    type="text"
                    enterKeyHint="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search movies, shows, actors…"
                    className="flex-1 bg-transparent text-white text-base sm:text-sm placeholder-white/40 outline-none min-w-0"
                    autoFocus
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        inputRef.current?.focus({ preventScroll: true });
                      }}
                      aria-label="Clear search"
                      className="flex-none p-1 text-white/40 hover:text-white/70 transition-colors"
                    >
                      <X className="w-4 h-4" strokeWidth={2} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={closeSearch}
                    className="flex-none text-sm font-medium hover:opacity-80 transition-opacity pl-1 whitespace-nowrap"
                    style={{ color: 'var(--apple-blue)' }}
                  >
                    Cancel
                  </button>
                </div>
              </form>

              {/* Suggestions dropdown — full width of search bar & scrollable above mobile keyboard */}
              {showDropdown && (
                <div
                  className="absolute top-full left-0 right-0 mt-2 rounded-2xl shadow-2xl overflow-y-auto overscroll-contain max-h-[min(52dvh,380px)] sm:max-h-[min(68vh,460px)]"
                  style={{
                    background: 'rgba(22,22,24,0.98)',
                    border: '1px solid rgba(255,255,255,0.1)',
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
                          className="w-full flex items-center gap-3 px-3.5 sm:px-4 py-2.5 hover:bg-white/6 active:bg-white/10 transition-colors text-left group"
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
                                  <span className="inline-flex items-center gap-0.5">
                                    <Star className="w-3 h-3 text-yellow-400 fill-yellow-400" />
                                    {item.vote_average.toFixed(1)}
                                  </span>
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

              {/* Recent searches dropdown — full width & scrollable above mobile keyboard */}
              {showHistoryDropdown && (
                <div
                  className="absolute top-full left-0 right-0 mt-2 rounded-2xl shadow-2xl overflow-y-auto overscroll-contain max-h-[min(52dvh,380px)] sm:max-h-[min(68vh,460px)]"
                  style={{
                    background: 'rgba(22,22,24,0.98)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    zIndex: 60,
                  }}
                >
                  <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-2.5 border-b border-white/10 bg-[#161618]/98">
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
                        className="flex-1 min-w-0 flex items-center gap-2.5 px-4 py-3 hover:bg-white/6 active:bg-white/10 transition-colors text-left"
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
                        aria-label={`Remove ${item.query} from search history`}
                        className="flex-none p-3 text-white/35 hover:text-red-400 active:text-red-400 transition-colors"
                        onClick={() => removeSearchHistory(item.query)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </>
    );
  }
);

export default AppleSearchBar;
