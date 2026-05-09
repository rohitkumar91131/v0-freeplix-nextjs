'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { TMDBMovie } from '@/lib/tmdb';
import { useAppStore } from '@/lib/store';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { fetchPopularMovies } from '@/lib/api';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import { Button } from '@/components/ui/button';
import { Heart, CheckCircle, Bookmark } from 'lucide-react';
import { SkeletonGrid } from '@/components/skeletons';

const WATCHED_BUTTON_OFFSET_CLASS = 'left-14';

export default function AllMoviesSection() {
  const { isFavorite } = useAppStore();
  const { addFavorite, removeFavorite, addToAlreadyWatched, removeFromAlreadyWatched, isAlreadyWatched, addToWatchlist, removeFromWatchlist, isInWatchlist } = useBackendActions();

  const [movies, setMovies] = useState<TMDBMovie[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [favoriteIds, setFavoriteIds] = useState<Set<number>>(new Set());
  const [watchedIds, setWatchedIds] = useState<Set<number>>(new Set());
  const [watchlistIds, setWatchlistIds] = useState<Set<number>>(new Set());

  const observerTarget = useRef<HTMLDivElement>(null);
  const isFetching = useRef(false);
  const pageRef = useRef(1);

  const fetchMovies = useCallback(async (pageNum: number) => {
    if (isFetching.current) return;
    isFetching.current = true;
    setLoading(true);
    try {
      const { results } = await fetchPopularMovies(pageNum);
      if (results.length === 0) {
        setHasMore(false);
      } else {
        setMovies((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          return [...prev, ...results.filter((m: TMDBMovie) => !existingIds.has(m.id))];
        });
        setFavoriteIds((prev) => {
          const updated = new Set(prev);
          results.forEach((m: TMDBMovie) => {
            if (isFavorite(m.id, 'movie')) updated.add(m.id);
          });
          return updated;
        });
        setWatchedIds((prev) => {
          const updated = new Set(prev);
          results.forEach((m: TMDBMovie) => {
            if (isAlreadyWatched(m.id, 'movie')) updated.add(m.id);
          });
          return updated;
        });
        setWatchlistIds((prev) => {
          const updated = new Set(prev);
          results.forEach((m: TMDBMovie) => {
            if (isInWatchlist(m.id, 'movie')) updated.add(m.id);
          });
          return updated;
        });
      }
    } catch (err) {
      console.error('[AllMoviesSection] Failed to fetch movies:', err);
    } finally {
      setLoading(false);
      setInitialLoading(false);
      isFetching.current = false;
    }
  }, [isFavorite, isAlreadyWatched, isInWatchlist]);

  useEffect(() => {
    fetchMovies(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasMore && !isFetching.current) {
          pageRef.current += 1;
          fetchMovies(pageRef.current);
        }
      },
      { threshold: 0.1 }
    );
    const target = observerTarget.current;
    if (target) observer.observe(target);
    return () => { if (target) observer.unobserve(target); };
  }, [hasMore, fetchMovies]);

  const handleFavoriteClick = (item: TMDBMovie) => {
    const isCurrentlyFavorite = favoriteIds.has(item.id);
    if (isCurrentlyFavorite) {
      removeFavorite(item.id, 'movie');
      setFavoriteIds((prev) => { const next = new Set(prev); next.delete(item.id); return next; });
    } else {
      addFavorite({ id: item.id, type: 'movie', title: item.title, poster_path: item.poster_path, overview: item.overview, vote_average: item.vote_average, date: item.release_date });
      setFavoriteIds((prev) => new Set([...prev, item.id]));
    }
  };

  const handleWatchedClick = (e: React.MouseEvent, item: TMDBMovie) => {
    e.preventDefault();
    e.stopPropagation();
    const isWatched = watchedIds.has(item.id);
    if (isWatched) {
      removeFromAlreadyWatched(item.id, 'movie');
      setWatchedIds((prev) => { const s = new Set(prev); s.delete(item.id); return s; });
    } else {
      addToAlreadyWatched({ id: item.id, type: 'movie', title: item.title, poster_path: item.poster_path, addedAt: Date.now() });
      setWatchedIds((prev) => new Set([...prev, item.id]));
    }
  };

  const handleWatchlistClick = (e: React.MouseEvent, item: TMDBMovie) => {
    e.preventDefault();
    e.stopPropagation();
    const inWatchlist = watchlistIds.has(item.id);
    if (inWatchlist) {
      removeFromWatchlist(item.id, 'movie');
      setWatchlistIds((prev) => { const s = new Set(prev); s.delete(item.id); return s; });
    } else {
      addToWatchlist({ id: item.id, type: 'movie', title: item.title, poster_path: item.poster_path, addedAt: Date.now() });
      setWatchlistIds((prev) => new Set([...prev, item.id]));
    }
  };

  return (
    <>
      {initialLoading ? (
        <SkeletonGrid count={12} columns={4} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {movies.map((item) => {
            const imageUrl = getTMDBImageUrl(item.poster_path, 'w342');
            const isFav = favoriteIds.has(item.id);
            const isWatched = watchedIds.has(item.id);
            const inWatchlist = watchlistIds.has(item.id);
              const year = item.release_date?.slice(0, 4);
              return (
                <div key={`movie-${item.id}`} className="group h-full">
                  <div className="relative h-full rounded-xl overflow-hidden bg-gradient-to-br from-gray-800 to-gray-900 shadow-lg hover:shadow-2xl transition-all duration-300 hover:-translate-y-2 cursor-pointer border border-gray-700/50 hover:border-gray-600">
                    <Link href={`/detail/movie/${item.id}`} className="absolute inset-0 z-10" aria-label={`Open details for ${item.title}`} />
                    <div className="relative aspect-[2/3] overflow-hidden bg-black/40">
                      {imageUrl ? (
                        <Image src={imageUrl} alt={item.title} fill className="object-cover group-hover:scale-110 transition-transform duration-500" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-muted-foreground">No Image</div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
                      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
                        <div className="bg-white/30 backdrop-blur-sm p-4 rounded-full hover:bg-white/50 transition-all">
                          <svg className="w-8 h-8 text-white fill-white" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3" /></svg>
                        </div>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="absolute top-3 right-3 bg-black/60 hover:bg-red-600/80 backdrop-blur-sm rounded-full transition-all duration-300 z-20"
                        onClick={(e: React.MouseEvent) => { e.preventDefault(); e.stopPropagation(); handleFavoriteClick(item); }}
                      >
                        <Heart className="w-5 h-5" fill={isFav ? 'currentColor' : 'none'} color={isFav ? '#ef4444' : 'white'} />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="absolute top-3 left-3 bg-black/60 hover:bg-purple-600/80 backdrop-blur-sm rounded-full transition-all duration-300 z-20"
                        onClick={(e: React.MouseEvent) => handleWatchlistClick(e, item)}
                        title={inWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
                      >
                        <Bookmark className="w-5 h-5" fill={inWatchlist ? 'currentColor' : 'none'} color={inWatchlist ? '#c084fc' : 'white'} />
                      </Button>
                      {/* Watched Button */}
                      <Button
                        size="icon"
                        variant="ghost"
                        className={`absolute top-3 ${WATCHED_BUTTON_OFFSET_CLASS} bg-black/60 hover:bg-green-600/80 backdrop-blur-sm rounded-full transition-all duration-300 z-20`}
                        onClick={(e: React.MouseEvent) => handleWatchedClick(e, item)}
                        title={isWatched ? 'Remove from Watched' : 'Mark as Watched'}
                      >
                        <CheckCircle className="w-5 h-5" fill={isWatched ? 'currentColor' : 'none'} color={isWatched ? '#22c55e' : 'white'} />
                      </Button>
                      <div className="absolute bottom-3 left-3 bg-black/70 backdrop-blur-sm px-2 py-1 rounded-lg flex items-center gap-1">
                        <span className="text-xs font-bold text-yellow-400">★</span>
                        <span className="text-xs font-semibold text-white">{item.vote_average.toFixed(1)}</span>
                      </div>
                    </div>
                    <div className="p-4 flex-1 flex flex-col gap-3 bg-gradient-to-b from-black/40 to-black/80">
                      <h3 className="font-bold text-sm leading-tight text-white line-clamp-2 group-hover:text-transparent group-hover:bg-gradient-to-r group-hover:from-purple-400 group-hover:to-pink-400 group-hover:bg-clip-text transition-all duration-300">{item.title}</h3>
                      <div className="flex items-center justify-between mt-auto pt-2 border-t border-gray-600/30">
                        <span className="text-xs text-gray-400 font-medium">{year}</span>
                        <span className="text-xs px-2 py-1 bg-blue-600/40 text-blue-300 rounded-full font-semibold">Film</span>
                      </div>
                    </div>
                  </div>
              </div>
            );
          })}
        </div>
      )}
      <div ref={observerTarget} className="py-8 flex justify-center">
        {loading && (
          <div className="flex items-center gap-2 text-gray-400 text-sm">
            <svg className="animate-spin h-5 w-5 text-purple-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Loading more movies...
          </div>
        )}
      </div>
    </>
  );
}
