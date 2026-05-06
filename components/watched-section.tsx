'use client';

import { useAppStore } from '@/lib/store';
import { getTMDBClient } from '@/lib/tmdb';
import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { CheckCircle, Trash2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

export default function WatchedSection() {
  const { alreadyWatched, removeFromAlreadyWatched } = useAppStore();
  const tmdbClient = getTMDBClient();

  if (alreadyWatched.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400">
        <CheckCircle className="w-10 h-10 mx-auto mb-3 opacity-40" />
        <p className="text-lg font-medium mb-1">No watched movies yet</p>
        <p className="text-sm text-gray-500">
          Mark movies and shows as watched from their detail page. Your "Already Watched" list helps us give you better recommendations.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-white">Already Watched</h2>
          <p className="text-sm text-gray-400 mt-1">
            Based on these, we&apos;ll recommend similar titles for you
          </p>
        </div>
        <span className="text-sm text-gray-500">{alreadyWatched.length} title{alreadyWatched.length !== 1 ? 's' : ''}</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        {alreadyWatched.map((item) => {
          const imageUrl = tmdbClient?.getImageUrl(item.poster_path, 'w342');
          const timeAgo = (() => {
            try {
              return formatDistanceToNow(new Date(item.addedAt), { addSuffix: true });
            } catch {
              return 'Recently';
            }
          })();

          return (
            <div key={`${item.type}-${item.id}`} className="group relative">
              <Link href={`/detail/${item.type}/${item.id}`}>
                <div className="relative rounded-xl overflow-hidden bg-gray-800 shadow-lg hover:shadow-2xl transition-all duration-300 hover:-translate-y-1 border border-gray-700/50 hover:border-gray-600">
                  <div className="aspect-[2/3] relative overflow-hidden">
                    {imageUrl ? (
                      <Image
                        src={imageUrl}
                        alt={item.title}
                        fill
                        className="object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-500 text-xs">
                        No Image
                      </div>
                    )}
                    {/* Watched badge */}
                    <div className="absolute top-2 left-2 bg-green-600/80 backdrop-blur-sm px-2 py-1 rounded-lg">
                      <span className="text-xs font-semibold text-white flex items-center gap-1">
                        <CheckCircle className="w-3 h-3" />
                        Watched
                      </span>
                    </div>
                  </div>
                  <div className="p-3">
                    <h3 className="font-semibold text-sm text-white line-clamp-1">{item.title}</h3>
                    <p className="text-xs text-gray-400 mt-1">{timeAgo}</p>
                  </div>
                </div>
              </Link>
              {/* Remove button */}
              <Button
                size="icon"
                variant="ghost"
                className="absolute top-2 right-2 bg-black/60 hover:bg-red-600/80 backdrop-blur-sm rounded-full w-7 h-7 transition-all duration-200 z-10"
                onClick={(e) => {
                  e.preventDefault();
                  removeFromAlreadyWatched(item.id, item.type);
                }}
              >
                <Trash2 className="w-3.5 h-3.5 text-white" />
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
