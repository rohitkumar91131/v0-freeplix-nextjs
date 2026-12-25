'use client';

import React, { useCallback } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { Button } from '@/components/ui/button';
import { Heart, CheckCircle, Bookmark } from 'lucide-react';
import LazyPosterImage from '@/components/lazy-poster-image';

export interface MediaCardData {
  id: number;
  media_type: 'movie' | 'tv';
  title: string;
  poster_path: string | null;
  vote_average: number;
  dateLabel?: string;
  badge?: string;
}

interface MediaCardProps {
  item: MediaCardData;
  isFav: boolean;
  isWatched: boolean;
  inWatchlist: boolean;
  priority?: boolean;
  onToggleFavorite: (id: number, type: 'movie' | 'tv') => void;
  onToggleWatched: (id: number, type: 'movie' | 'tv') => void;
  onToggleWatchlist: (id: number, type: 'movie' | 'tv') => void;
}

function animateTap(target: HTMLElement | null) {
  if (!target) return;
  if (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }
  gsap.fromTo(
    target,
    { scale: 0.78 },
    { scale: 1, duration: 0.34, ease: 'back.out(2.2)', overwrite: 'auto' }
  );
}

const MediaCard = React.memo(function MediaCard({
  item,
  isFav,
  isWatched,
  inWatchlist,
  priority = false,
  onToggleFavorite,
  onToggleWatched,
  onToggleWatchlist,
}: MediaCardProps) {
  const handleFav = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      animateTap(e.currentTarget);
      onToggleFavorite(item.id, item.media_type);
    },
    [item.id, item.media_type, onToggleFavorite]
  );

  const handleWatched = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      animateTap(e.currentTarget);
      onToggleWatched(item.id, item.media_type);
    },
    [item.id, item.media_type, onToggleWatched]
  );

  const handleWatchlist = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      animateTap(e.currentTarget);
      onToggleWatchlist(item.id, item.media_type);
    },
    [item.id, item.media_type, onToggleWatchlist]
  );

  return (
    <div className="group h-full media-card-contain">
      <div className="relative h-full rounded-xl overflow-hidden bg-gradient-to-br from-gray-800 to-gray-900 shadow-md md:hover:shadow-xl transition-transform duration-200 md:hover:-translate-y-1.5 cursor-pointer border border-gray-700/50 md:hover:border-gray-600 flex flex-col">
        <Link
          href={`/detail/${item.media_type}/${item.id}`}
          className="absolute inset-0 z-10"
          aria-label={`Open details for ${item.title}`}
        />

        <div className="relative aspect-[2/3] overflow-hidden bg-black/40">
          <LazyPosterImage
            posterPath={item.poster_path}
            alt={item.title}
            priority={priority}
            className="md:group-hover:scale-105 transition-transform duration-300"
          />

          {/* Hover play affordance (desktop only to keep mobile GPU clean) */}
          <div className="hidden md:flex absolute inset-0 bg-gradient-to-t from-black via-black/35 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none items-center justify-center">
            <div className="bg-white/25 p-3.5 rounded-full">
              <svg className="w-7 h-7 text-white fill-white" viewBox="0 0 24 24">
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
            </div>
          </div>

          {/* Favorite Button */}
          <Button
            size="icon"
            variant="ghost"
            className="absolute top-2 right-2 sm:top-3 sm:right-3 h-8 w-8 sm:h-9 sm:w-9 bg-black/75 hover:bg-red-600/85 rounded-full z-20"
            onClick={handleFav}
            title={isFav ? 'Remove from Favorites' : 'Add to Favorites'}
          >
            <Heart
              className="w-4 h-4 sm:w-5 sm:h-5"
              fill={isFav ? 'currentColor' : 'none'}
              color={isFav ? '#ef4444' : 'white'}
            />
          </Button>

          {/* Watchlist Button */}
          <Button
            size="icon"
            variant="ghost"
            className="absolute top-2 left-2 sm:top-3 sm:left-3 h-8 w-8 sm:h-9 sm:w-9 bg-black/75 hover:bg-purple-600/85 rounded-full z-20"
            onClick={handleWatchlist}
            title={inWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
          >
            <Bookmark
              className="w-4 h-4 sm:w-5 sm:h-5"
              fill={inWatchlist ? 'currentColor' : 'none'}
              color={inWatchlist ? '#c084fc' : 'white'}
            />
          </Button>

          {/* Watched Button */}
          <Button
            size="icon"
            variant="ghost"
            className="absolute top-2 left-11 sm:top-3 sm:left-14 h-8 w-8 sm:h-9 sm:w-9 bg-black/75 hover:bg-green-600/85 rounded-full z-20"
            onClick={handleWatched}
            title={isWatched ? 'Remove from Watched' : 'Mark as Watched'}
          >
            <CheckCircle
              className="w-4 h-4 sm:w-5 sm:h-5"
              fill={isWatched ? 'currentColor' : 'none'}
              color={isWatched ? '#22c55e' : 'white'}
            />
          </Button>

          {/* Rating Badge */}
          <div className="absolute bottom-2 left-2 sm:bottom-3 sm:left-3 bg-black/80 px-2 py-0.5 sm:py-1 rounded-lg flex items-center gap-1">
            <span className="text-xs font-bold text-yellow-400">★</span>
            <span className="text-xs font-semibold text-white">
              {typeof item.vote_average === 'number' ? item.vote_average.toFixed(1) : '0.0'}
            </span>
          </div>

          {/* Optional New / Status Badge */}
          {item.badge && (
            <div className="absolute bottom-2 right-2 sm:bottom-3 sm:right-3 bg-emerald-600/90 px-2 py-0.5 rounded-lg">
              <span className="text-[10px] sm:text-[11px] font-semibold text-white">
                {item.badge}
              </span>
            </div>
          )}
        </div>

        <div className="p-3 sm:p-4 flex-1 flex flex-col gap-2 sm:gap-3 bg-gradient-to-b from-black/40 to-black/80">
          <h3 className="font-bold text-xs sm:text-sm leading-tight text-white line-clamp-2 md:group-hover:text-blue-300 transition-colors duration-200">
            {item.title}
          </h3>
          <div className="flex items-center justify-between gap-1 mt-auto pt-2 border-t border-gray-600/30">
            <span className="text-[11px] sm:text-xs text-gray-400 font-medium truncate">
              {item.dateLabel || ''}
            </span>
            <span
              className={`text-[10px] sm:text-xs px-2 py-0.5 sm:py-1 rounded-full font-semibold shrink-0 ${
                item.media_type === 'movie'
                  ? 'bg-blue-600/40 text-blue-300'
                  : 'bg-purple-600/40 text-purple-300'
              }`}
            >
              {item.media_type === 'movie' ? 'Film' : 'Series'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
});

export default MediaCard;
