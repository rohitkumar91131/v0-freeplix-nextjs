'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import Header from '@/components/header';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Heart, Star, Trash2 } from '@/components/icons';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import type { ServerFavoriteItem } from '@/lib/user-data-server';

interface FavoritesClientProps {
  initialItems: ServerFavoriteItem[];
  authenticated: boolean;
}

export default function FavoritesClient({ initialItems, authenticated }: FavoritesClientProps) {
  const { mongoSynced, favorites, removeFavorite } = useBackendActions();
  const [hydrated, setHydrated] = useState(false);
  const [removedKeys, setRemovedKeys] = useState<Set<string>>(new Set());

  useEffect(() => {
    setHydrated(true);
  }, []);

  const baseItems = authenticated
    ? mongoSynced
      ? favorites
      : initialItems
    : hydrated
      ? favorites
      : initialItems;

  const displayedItems = baseItems.filter(
    (item) => !removedKeys.has(`${item.type}-${String(item.id)}`)
  );

  const handleRemove = (id: number, type: 'movie' | 'tv') => {
    setRemovedKeys((prev) => new Set(prev).add(`${type}-${String(id)}`));
    removeFavorite(id, type);
  };

  if (displayedItems.length === 0) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-8">
          <h1 className="text-3xl font-bold mb-8">My Favorites</h1>
          <div className="text-center py-12">
            <Heart className="w-12 h-12 text-gray-400 mx-auto mb-4 opacity-50" />
            <p className="text-muted-foreground text-lg">No favorites yet</p>
            <p className="text-sm text-muted-foreground mt-2">
              Start adding movies and TV shows to your favorites
            </p>
            <Button asChild className="mt-6">
              <Link href="/">Browse Content</Link>
            </Button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold mb-8">My Favorites ({displayedItems.length})</h1>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
          {displayedItems.map((item) => {
            const imageUrl = getTMDBImageUrl(item.poster_path, 'w342');

            return (
              <div key={`${item.type}-${item.id}`} className="group h-full">
                <Card className="relative overflow-hidden hover:shadow-lg transition-shadow h-full flex flex-col p-0 gap-0">
                  <Link
                    href={`/detail/${item.type}/${item.id}`}
                    className="flex-1 flex flex-col cursor-pointer"
                    aria-label={`Open details for ${item.title}`}
                  >
                    <div className="relative aspect-[2/3] overflow-hidden bg-muted">
                      {imageUrl ? (
                        <Image
                          src={imageUrl}
                          alt={item.title}
                          fill
                          className="object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                          No Image
                        </div>
                      )}
                    </div>
                    <div className="p-3 sm:p-4 flex-1 flex flex-col gap-2">
                      <h3 className="font-semibold text-xs sm:text-sm line-clamp-2">{item.title}</h3>
                      <div className="flex items-center justify-between mt-auto">
                        <span className="text-[11px] sm:text-xs bg-muted px-2 py-0.5 sm:py-1 rounded">
                          {item.type === 'movie' ? 'Movie' : 'TV Show'}
                        </span>
                        <span className="text-xs sm:text-sm font-medium flex items-center gap-1">
                          <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400" />
                          {typeof item.vote_average === 'number' ? item.vote_average.toFixed(1) : '0.0'}
                        </span>
                      </div>
                    </div>
                  </Link>

                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Remove ${item.title} from favorites`}
                    title="Remove from Favorites"
                    className="absolute top-2 right-2 h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-black/75 hover:bg-red-600 active:bg-red-600 text-white shadow-md z-20"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleRemove(item.id, item.type);
                    }}
                  >
                    <Trash2 className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                  </Button>
                </Card>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
