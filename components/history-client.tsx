'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import Header from '@/components/header';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Clock, Trash2 } from '@/components/icons';
import { formatDistanceToNow } from 'date-fns';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import type { ServerWatchHistoryItem } from '@/lib/user-data-server';

interface HistoryClientProps {
  initialItems: ServerWatchHistoryItem[];
  authenticated: boolean;
}

export default function HistoryClient({ initialItems, authenticated }: HistoryClientProps) {
  const { watchHistory, removeFromWatchHistory } = useBackendActions();
  const [hydrated, setHydrated] = useState(false);
  const [removedKeys, setRemovedKeys] = useState<Set<string>>(new Set());

  useEffect(() => {
    setHydrated(true);
  }, []);

  const displayedItems =
    !hydrated || (authenticated && watchHistory.length === 0 && initialItems.length > 0)
      ? initialItems.filter((item) => !removedKeys.has(`${item.type}-${item.id}`))
      : watchHistory;

  const formatTimeAgo = (timestamp: number) => {
    try {
      return formatDistanceToNow(new Date(timestamp), { addSuffix: true });
    } catch {
      return 'Recently';
    }
  };

  const handleRemove = (id: number, type: 'movie' | 'tv') => {
    setRemovedKeys((prev) => new Set(prev).add(`${type}-${id}`));
    removeFromWatchHistory(id, type);
  };

  if (displayedItems.length === 0) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-8">
          <h1 className="text-3xl font-bold mb-8">Watch History</h1>
          <div className="text-center py-12">
            <Clock className="w-12 h-12 text-gray-400 mx-auto mb-4 opacity-50" />
            <p className="text-muted-foreground text-lg">No watch history yet</p>
            <p className="text-sm text-muted-foreground mt-2">
              Start watching movies and TV shows to build your history
            </p>
            <Button asChild className="mt-6">
              <Link href="/">Start Watching</Link>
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
        <h1 className="text-3xl font-bold mb-8">Watch History</h1>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
          {displayedItems.map((item) => {
            const imageUrl = getTMDBImageUrl(item.poster_path, 'w342');
            const timeAgo = formatTimeAgo(item.watchedAt);

            return (
              <div key={`${item.type}-${item.id}`} className="group">
                <Card className="relative overflow-hidden hover:shadow-lg transition-shadow cursor-pointer h-full flex flex-col p-0 gap-0">
                  <Link
                    href={`/player/${item.type}/${item.id}`}
                    className="absolute inset-0 z-10"
                    aria-label={`Open player for ${item.title}`}
                  />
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
                    {item.progress && (
                      <div className="absolute bottom-0 left-0 right-0 h-1 bg-gray-800">
                        <div className="h-full bg-red-600" style={{ width: `${item.progress}%` }} />
                      </div>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      className="absolute top-2 right-2 h-8 w-8 sm:h-9 sm:w-9 bg-black/50 hover:bg-red-600 z-20"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleRemove(item.id, item.type);
                      }}
                    >
                      <Trash2 className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                    </Button>
                  </div>
                  <div className="p-3 sm:p-4 flex-1 flex flex-col gap-2">
                    <h3 className="font-semibold text-xs sm:text-sm line-clamp-2">{item.title}</h3>
                    <div className="flex items-center justify-between gap-1 mt-auto text-[11px] sm:text-xs">
                      <span className="text-muted-foreground truncate">{timeAgo}</span>
                      <span className="bg-muted px-2 py-0.5 sm:py-1 rounded shrink-0">
                        {item.type === 'movie' ? 'Movie' : 'TV Show'}
                      </span>
                    </div>
                  </div>
                </Card>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
