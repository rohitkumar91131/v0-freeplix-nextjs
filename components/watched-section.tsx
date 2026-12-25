'use client';

import { useEffect, useState } from 'react';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import type { ServerAlreadyWatchedItem } from '@/lib/user-data-server';
import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { CheckCircle, Trash2 } from '@/components/icons';
import { formatDistanceToNow } from 'date-fns';
import { getTMDBImageUrl } from '@/lib/tmdb-image';

interface WatchedSectionProps {
  initialItems?: ServerAlreadyWatchedItem[];
  authenticated?: boolean;
}

export default function WatchedSection({
  initialItems = [],
  authenticated = false,
}: WatchedSectionProps) {
  const { mongoSynced, alreadyWatched, removeFromAlreadyWatched } = useBackendActions();
  const [hydrated, setHydrated] = useState(false);
  const [removedKeys, setRemovedKeys] = useState<Set<string>>(new Set());

  useEffect(() => {
    setHydrated(true);
  }, []);

  const baseItems = authenticated
    ? mongoSynced
      ? alreadyWatched
      : initialItems
    : hydrated
      ? alreadyWatched
      : initialItems;

  const displayedItems = baseItems.filter(
    (item) => !removedKeys.has(`${item.type}-${String(item.id)}`)
  );

  if (displayedItems.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400">
        <CheckCircle className="w-10 h-10 mx-auto mb-3 opacity-40" />
        <p className="text-lg font-medium mb-1">No watched movies yet</p>
        <p className="text-sm text-gray-500">
          Mark movies and shows as watched from their detail page to keep track of what you&apos;ve seen.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-white">Already Watched</h2>
        </div>
        <span className="text-sm text-gray-500">{displayedItems.length} title{displayedItems.length !== 1 ? 's' : ''}</span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
        {displayedItems.map((item) => {
          const imageUrl = getTMDBImageUrl(item.poster_path, 'w342');
          const timeAgo = (() => {
            try {
              return formatDistanceToNow(new Date(item.addedAt), { addSuffix: true });
            } catch {
              return 'Recently';
            }
          })();

          return (
            <div key={`${item.type}-${item.id}`} className="group relative h-full">
              <Link href={`/detail/${item.type}/${item.id}`} className="block h-full">
                <div className="relative h-full rounded-xl overflow-hidden bg-gray-800 shadow-lg hover:shadow-2xl transition-all duration-300 hover:-translate-y-1 border border-gray-700/50 hover:border-gray-600 flex flex-col">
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
                    <div className="absolute top-2 left-2 bg-green-600/85 px-2 py-1 rounded-lg">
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
                type="button"
                size="icon"
                variant="ghost"
                aria-label={`Remove ${item.title} from watched`}
                title="Remove from Watched"
                className="absolute top-2 right-2 h-8 w-8 sm:h-9 sm:w-9 bg-black/75 hover:bg-red-600 active:bg-red-600 rounded-full shadow-md transition-colors duration-200 z-20"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setRemovedKeys((prev) => new Set(prev).add(`${item.type}-${String(item.id)}`));
                  removeFromAlreadyWatched(item.id, item.type);
                }}
              >
                <Trash2 className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
