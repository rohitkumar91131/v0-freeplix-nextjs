'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { getTMDBClient } from '@/lib/tmdb';
import Header from '@/components/header';
import Link from 'next/link';
import Image from 'next/image';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Clock, Trash2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

export default function HistoryPage() {
  const router = useRouter();
  const { apiKey, watchHistory, removeFromWatchHistory } = useAppStore();

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_TMDB_API_KEY && !apiKey) {
      router.push('/setup');
    }
  }, [apiKey, router]);

  if (!process.env.NEXT_PUBLIC_TMDB_API_KEY && !apiKey) return null;

  const tmdbClient = getTMDBClient();

  const formatTimeAgo = (timestamp: number) => {
    try {
      return formatDistanceToNow(new Date(timestamp), { addSuffix: true });
    } catch {
      return 'Recently';
    }
  };

  if (watchHistory.length === 0) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-8">
          <h1 className="text-3xl font-bold mb-8">Watch History</h1>
          <div className="text-center py-12">
            <Clock className="w-12 h-12 text-gray-400 mx-auto mb-4 opacity-50" />
            <p className="text-muted-foreground text-lg">No watch history yet</p>
            <p className="text-sm text-muted-foreground mt-2">Start watching movies and TV shows to build your history</p>
            <Link href="/">
              <Button className="mt-6">Start Watching</Button>
            </Link>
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {watchHistory.map((item) => {
            const imageUrl = tmdbClient?.getImageUrl(item.poster_path, 'w342');
            const timeAgo = formatTimeAgo(item.watchedAt);

            return (
              <div key={`${item.type}-${item.id}`} className="group">
                <Link href={`/player/${item.type}/${item.id}`}>
                  <Card className="overflow-hidden hover:shadow-lg transition-shadow cursor-pointer h-full flex flex-col">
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
                          <div
                            className="h-full bg-red-600"
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        className="absolute top-2 right-2 bg-black/50 hover:bg-red-600"
                        onClick={(e) => {
                          e.preventDefault();
                          removeFromWatchHistory(item.id, item.type);
                        }}
                      >
                        <Trash2 className="w-5 h-5 text-white" />
                      </Button>
                    </div>
                    <div className="p-4 flex-1 flex flex-col gap-2">
                      <h3 className="font-semibold line-clamp-2">{item.title}</h3>
                      <div className="flex items-center justify-between mt-auto text-xs">
                        <span className="text-muted-foreground">{timeAgo}</span>
                        <span className="bg-muted px-2 py-1 rounded">
                          {item.type === 'movie' ? 'Movie' : 'TV Show'}
                        </span>
                      </div>
                    </div>
                  </Card>
                </Link>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
