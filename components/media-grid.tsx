'use client';

import Link from 'next/link';
import Image from 'next/image';
import { TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { Button } from '@/components/ui/button';
import { Heart, CheckCircle, Bookmark } from '@/components/icons';
import { useState } from 'react';
import { useInfiniteScroll } from '@/lib/hooks/useInfiniteScroll';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { getTMDBImageUrl } from '@/lib/tmdb-image';

interface MediaGridProps {
  items: (TMDBMovie | TMDBTVShow)[];
  type: 'movie' | 'tv';
}

export default function MediaGrid({ items, type }: MediaGridProps) {
  const { addFavorite, removeFavorite, isFavorite, addToAlreadyWatched, removeFromAlreadyWatched, isAlreadyWatched, addToWatchlist, removeFromWatchlist, isInWatchlist } = useBackendActions();
  const [favoriteIds, setFavoriteIds] = useState(
    new Set(items.filter((item) => isFavorite(item.id, type)).map((item) => item.id))
  );
  const [watchedIds, setWatchedIds] = useState(
    new Set(items.filter((item) => isAlreadyWatched(item.id, type)).map((item) => item.id))
  );
  const [watchlistIds, setWatchlistIds] = useState(
    new Set(items.filter((item) => isInWatchlist(item.id, type)).map((item) => item.id))
  );

  // Infinite scroll hook
  const {
    displayedItems,
    hasMore,
    observerTarget,
  } = useInfiniteScroll(items, { initialSize: 12, loadMoreSize: 12 });

  const handleFavoriteClick = (item: TMDBMovie | TMDBTVShow) => {
    const isCurrentlyFavorite = favoriteIds.has(item.id);

    if (isCurrentlyFavorite) {
      removeFavorite(item.id, type);
      setFavoriteIds((prev) => {
        const newSet = new Set(prev);
        newSet.delete(item.id);
        return newSet;
      });
    } else {
      addFavorite({
        id: item.id,
        type,
        title: 'title' in item ? item.title : item.name,
        poster_path: item.poster_path,
        overview: item.overview,
        vote_average: item.vote_average,
        date: 'release_date' in item ? item.release_date : item.first_air_date,
      });
      setFavoriteIds((prev) => new Set([...prev, item.id]));
    }
  };

  const handleWatchedClick = (e: React.MouseEvent, item: TMDBMovie | TMDBTVShow) => {
    e.preventDefault();
    e.stopPropagation();
    const isWatched = watchedIds.has(item.id);
    if (isWatched) {
      removeFromAlreadyWatched(item.id, type);
      setWatchedIds((prev) => { const s = new Set(prev); s.delete(item.id); return s; });
    } else {
      addToAlreadyWatched({
        id: item.id,
        type,
        title: 'title' in item ? item.title : item.name,
        poster_path: item.poster_path,
        addedAt: Date.now(),
      });
      setWatchedIds((prev) => new Set([...prev, item.id]));
      setWatchlistIds((prev) => { const s = new Set(prev); s.delete(item.id); return s; });
    }
  };

  const handleWatchlistClick = (e: React.MouseEvent, item: TMDBMovie | TMDBTVShow) => {
    e.preventDefault();
    e.stopPropagation();
    const inWatchlist = watchlistIds.has(item.id);
    if (inWatchlist) {
      removeFromWatchlist(item.id, type);
      setWatchlistIds((prev) => { const s = new Set(prev); s.delete(item.id); return s; });
    } else {
      addToWatchlist({
        id: item.id,
        type,
        title: 'title' in item ? item.title : item.name,
        poster_path: item.poster_path,
        addedAt: Date.now(),
      });
      setWatchlistIds((prev) => new Set([...prev, item.id]));
      setWatchedIds((prev) => { const s = new Set(prev); s.delete(item.id); return s; });
    }
  };

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
        {displayedItems.map((item) => {
        const title = 'title' in item ? item.title : item.name;
        const imageUrl = getTMDBImageUrl(item.poster_path, 'w342');
        const isFav = favoriteIds.has(item.id);
        const isWatched = watchedIds.has(item.id);
        const inWatchlist = watchlistIds.has(item.id);
        const year = 'release_date' in item ? item.release_date?.slice(0, 4) : item.first_air_date?.slice(0, 4);

        return (
          <div key={`${type}-${item.id}`} className="group h-full">
              <div className="relative h-full rounded-xl overflow-hidden bg-gradient-to-br from-gray-800 to-gray-900 shadow-lg hover:shadow-2xl transition-all duration-300 hover:-translate-y-2 cursor-pointer border border-gray-700/50 hover:border-gray-600">
                <Link href={`/detail/${type}/${item.id}`} className="absolute inset-0 z-10" aria-label={`Open details for ${title}`} />
                {/* Image Container */}
                <div className="relative aspect-[2/3] overflow-hidden bg-black/40">
                  {imageUrl ? (
                    <Image
                      src={imageUrl}
                      alt={title}
                      fill
                      className="object-cover group-hover:scale-110 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                      No Image
                    </div>
                  )}
                  
                  {/* Gradient Overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                  
                  {/* Play Button - Overlay on Hover */}
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    <div className="bg-white/30 backdrop-blur-sm p-4 rounded-full hover:bg-white/50 transition-all">
                      <svg className="w-8 h-8 text-white fill-white" viewBox="0 0 24 24">
                        <polygon points="5 3 19 12 5 21 5 3" />
                      </svg>
                    </div>
                  </div>

                  {/* Favorite Button */}
                  <Button
                    size="icon"
                    variant="ghost"
                    className="absolute top-3 right-3 bg-black/60 hover:bg-red-600/80 backdrop-blur-sm rounded-full transition-all duration-300 z-20"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleFavoriteClick(item);
                    }}
                  >
                    <Heart
                      className="w-5 h-5"
                      fill={isFav ? 'currentColor' : 'none'}
                      color={isFav ? '#ef4444' : 'white'}
                    />
                  </Button>

                  {/* Watched Button */}
                  <Button
                    size="icon"
                    variant="ghost"
                    className="absolute top-3 left-3 bg-black/60 hover:bg-green-600/80 backdrop-blur-sm rounded-full transition-all duration-300 z-20"
                    onClick={(e) => handleWatchedClick(e, item)}
                    title={isWatched ? 'Remove from Watched' : 'Mark as Watched'}
                  >
                    <CheckCircle
                      className="w-5 h-5"
                      fill={isWatched ? 'currentColor' : 'none'}
                      color={isWatched ? '#22c55e' : 'white'}
                    />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="absolute top-3 left-14 bg-black/60 hover:bg-purple-600/80 backdrop-blur-sm rounded-full transition-all duration-300 z-20"
                    onClick={(e) => handleWatchlistClick(e, item)}
                    title={inWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
                  >
                    <Bookmark
                      className="w-5 h-5"
                      fill={inWatchlist ? 'currentColor' : 'none'}
                      color={inWatchlist ? '#c084fc' : 'white'}
                    />
                  </Button>

                  {/* Rating Badge */}
                  <div className="absolute bottom-3 left-3 bg-black/70 backdrop-blur-sm px-2 py-1 rounded-lg flex items-center gap-1">
                    <span className="text-xs font-bold text-yellow-400">★</span>
                    <span className="text-xs font-semibold text-white">{item.vote_average.toFixed(1)}</span>
                  </div>
                </div>

                {/* Content Section */}
                <div className="p-4 flex-1 flex flex-col gap-3 bg-gradient-to-b from-black/40 to-black/80">
                  <div>
                    <h3 className="font-bold text-sm leading-tight text-white line-clamp-2 group-hover:text-transparent group-hover:bg-gradient-to-r group-hover:from-purple-400 group-hover:to-pink-400 group-hover:bg-clip-text transition-all duration-300">
                      {title}
                    </h3>
                  </div>
                  
                  <div className="flex items-center justify-between mt-auto pt-2 border-t border-gray-600/30">
                    <span className="text-xs text-gray-400 font-medium">{year}</span>
                    <span className="text-xs px-2 py-1 bg-purple-600/40 text-purple-300 rounded-full font-semibold">
                      {type === 'movie' ? 'Film' : 'Series'}
                    </span>
                  </div>
                </div>
              </div>
          </div>
        );
      })}
      </div>
      {/* Infinite scroll sentinel — always in DOM so the observer can attach */}
      <div ref={observerTarget} className="py-8 text-center text-gray-400">
        {hasMore && 'Loading more...'}
      </div>
    </>
  );
}
