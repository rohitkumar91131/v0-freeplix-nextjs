'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import Header from '@/components/header';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Bookmark, CheckCircle, Trash2 } from '@/components/icons';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import type { ServerWatchlistItem } from '@/lib/user-data-server';

interface WatchlistClientProps {
  initialItems: ServerWatchlistItem[];
  authenticated: boolean;
}

export default function WatchlistClient({ initialItems, authenticated }: WatchlistClientProps) {
  const { mongoSynced, watchlist, removeFromWatchlist, addToAlreadyWatched } = useBackendActions();
  const [hydrated, setHydrated] = useState(false);
  const [removedKeys, setRemovedKeys] = useState<Set<string>>(new Set());
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setHydrated(true);
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showStatus = (message: string) => {
    setStatusMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setStatusMessage(null), 2400);
  };

  const baseItems = authenticated
    ? mongoSynced
      ? watchlist
      : initialItems
    : hydrated
      ? watchlist
      : initialItems;

  const displayedItems = baseItems.filter(
    (item) => !removedKeys.has(`${item.type}-${String(item.id)}`)
  );

  const handleRemove = (item: { id: number; type: 'movie' | 'tv'; title: string }) => {
    const key = `${item.type}-${String(item.id)}`;
    setRemovedKeys((prev) => new Set(prev).add(key));
    removeFromWatchlist(item.id, item.type);
    showStatus(`Removed "${item.title}" from Watchlist`);
  };

  const handleMarkAsWatched = (item: ServerWatchlistItem) => {
    const key = `${item.type}-${String(item.id)}`;
    setRemovedKeys((prev) => new Set(prev).add(key));
    addToAlreadyWatched({
      id: item.id,
      type: item.type,
      title: item.title,
      poster_path: item.poster_path,
      addedAt: Date.now(),
    });
    showStatus(`Marked "${item.title}" as Watched`);
  };

  if (displayedItems.length === 0) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-8">
          <h1 className="text-3xl font-bold mb-8">Watchlist</h1>
          <div className="text-center py-12">
            <Bookmark className="w-12 h-12 text-gray-400 mx-auto mb-4 opacity-50" />
            <p className="text-muted-foreground text-lg">No items in watchlist</p>
            <p className="text-sm text-muted-foreground mt-2">
              Add movies and TV shows to watch later
            </p>
            <Button asChild className="mt-6">
              <Link href="/">Browse Content</Link>
            </Button>
          </div>
        </main>
        {statusMessage && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-zinc-900/95 border border-white/15 text-white text-xs sm:text-sm font-medium shadow-2xl whitespace-nowrap">
            {statusMessage}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold mb-8">Watchlist ({displayedItems.length})</h1>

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
                      </div>
                    </div>
                  </Link>

                  {/* Mark as Watched button (moves from Watchlist -> Watched) */}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Mark ${item.title} as watched`}
                    title="Mark as Watched"
                    className="absolute top-2 left-2 h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-black/75 hover:bg-green-600 active:bg-green-600 text-white shadow-md z-20"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleMarkAsWatched(item);
                    }}
                  >
                    <CheckCircle className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                  </Button>

                  {/* Remove from Watchlist button */}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Remove ${item.title} from watchlist`}
                    title="Remove from Watchlist"
                    className="absolute top-2 right-2 h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-black/75 hover:bg-red-600 active:bg-red-600 text-white shadow-md z-20"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleRemove(item);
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

      {statusMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-zinc-900/95 border border-white/15 text-white text-xs sm:text-sm font-medium shadow-2xl whitespace-nowrap">
          {statusMessage}
        </div>
      )}
    </div>
  );
}
