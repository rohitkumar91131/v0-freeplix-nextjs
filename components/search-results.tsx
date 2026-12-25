'use client';

import Link from 'next/link';
import Image from 'next/image';
import { TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { useAppStore } from '@/lib/store';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Heart, Bookmark } from 'lucide-react';
import { useState } from 'react';
import { useInfiniteScroll } from '@/lib/hooks/useInfiniteScroll';

interface SearchResultsProps {
  results: (TMDBMovie | TMDBTVShow)[];
}

export default function SearchResults({ results }: SearchResultsProps) {
  const { isFavorite, isInWatchlist } = useAppStore();
  const { addFavorite, removeFavorite, addToWatchlist, removeFromWatchlist } = useBackendActions();
  const [favoriteIds, setFavoriteIds] = useState(
    new Set(
      results
        .filter((item) => isFavorite(item.id, 'title' in item ? 'movie' : 'tv'))
        .map((item) => item.id)
    )
  );
  const [watchlistIds, setWatchlistIds] = useState(
    new Set(
      results
        .filter((item) => isInWatchlist(item.id, 'title' in item ? 'movie' : 'tv'))
        .map((item) => item.id)
    )
  );

  const { displayedItems, hasMore, observerTarget } = useInfiniteScroll(results, { initialSize: 12, loadMoreSize: 12 });

  const handleFavoriteClick = (item: TMDBMovie | TMDBTVShow) => {
    const type = 'title' in item ? 'movie' : 'tv';
    const isCurrentlyFavorite = favoriteIds.has(item.id);
    if (isCurrentlyFavorite) {
      removeFavorite(item.id, type);
      setFavoriteIds((prev) => { const newSet = new Set(prev); newSet.delete(item.id); return newSet; });
    } else {
      addFavorite({ id: item.id, type, title: 'title' in item ? item.title : item.name, poster_path: item.poster_path, overview: item.overview, vote_average: item.vote_average, date: 'release_date' in item ? item.release_date : item.first_air_date });
      setFavoriteIds((prev) => new Set([...prev, item.id]));
    }
  };

  const handleWatchlistClick = (item: TMDBMovie | TMDBTVShow) => {
    const type = 'title' in item ? 'movie' : 'tv';
    const inWatchlist = watchlistIds.has(item.id);
    if (inWatchlist) {
      removeFromWatchlist(item.id, type);
      setWatchlistIds((prev) => { const newSet = new Set(prev); newSet.delete(item.id); return newSet; });
    } else {
      addToWatchlist({ id: item.id, type, title: 'title' in item ? item.title : item.name, poster_path: item.poster_path, addedAt: Date.now() });
      setWatchlistIds((prev) => new Set([...prev, item.id]));
    }
  };

  if (results.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground text-lg">No results found</p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
        {displayedItems.map((item) => {
          const type = 'title' in item ? 'movie' : 'tv';
          const title = 'title' in item ? item.title : item.name;
          const imageUrl = getTMDBImageUrl(item.poster_path, 'w342');
          const isFav = favoriteIds.has(item.id);
            const inWatchlist = watchlistIds.has(item.id);
            return (
              <div key={`${type}-${item.id}`} className="group">
                <Card className="relative overflow-hidden hover:shadow-lg transition-shadow cursor-pointer h-full flex flex-col p-0 gap-0">
                  <Link href={`/detail/${type}/${item.id}`} className="absolute inset-0 z-10" aria-label={`Open details for ${title}`} />
                  <div className="relative aspect-[2/3] overflow-hidden bg-muted">
                    {imageUrl ? (
                      <Image src={imageUrl} alt={title} fill className="object-cover group-hover:scale-105 transition-transform duration-300" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-muted-foreground">No Image</div>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      className="absolute top-2 right-2 bg-black/50 hover:bg-black/70 z-20"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleFavoriteClick(item); }}
                    >
                      <Heart className="w-5 h-5" fill={isFav ? 'currentColor' : 'none'} color={isFav ? '#ef4444' : 'white'} />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="absolute top-2 left-2 bg-black/50 hover:bg-purple-600/80 z-20"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleWatchlistClick(item); }}
                    >
                      <Bookmark className="w-5 h-5" fill={inWatchlist ? 'currentColor' : 'none'} color={inWatchlist ? '#c084fc' : 'white'} />
                    </Button>
                  </div>
                  <div className="p-4 flex-1 flex flex-col gap-2">
                    <h3 className="font-semibold line-clamp-2">{title}</h3>
                    <div className="flex items-center justify-between mt-auto">
                      <span className="text-sm text-muted-foreground">
                        {'release_date' in item ? item.release_date?.slice(0, 4) : item.first_air_date?.slice(0, 4)}
                      </span>
                      <span className="text-sm font-medium flex items-center gap-1">★ {item.vote_average.toFixed(1)}</span>
                    </div>
                  </div>
                </Card>
            </div>
          );
        })}
      </div>
      <div ref={observerTarget} className="py-8 text-center text-gray-400">
        {hasMore && 'Loading more results...'}
      </div>
    </>
  );
}
