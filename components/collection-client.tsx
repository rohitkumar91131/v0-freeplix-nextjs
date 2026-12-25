'use client';

import React, { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { TMDBCollection, TMDBMovie } from '@/lib/tmdb';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import Header from '@/components/header';
import ScrollToTopButton from '@/components/scroll-to-top';
import MediaCard, { type MediaCardData } from '@/components/media-card';
import ImageGallery, { type GallerySection } from '@/components/image-gallery';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, Film, Images } from '@/components/icons';

interface CollectionClientProps {
  collection: TMDBCollection;
}

export default function CollectionClient({ collection }: CollectionClientProps) {
  const {
    favorites,
    alreadyWatched,
    watchlist,
    addFavorite,
    removeFavorite,
    addToAlreadyWatched,
    removeFromAlreadyWatched,
    addToWatchlist,
    removeFromWatchlist,
  } = useBackendActions();

  const [activeTab, setActiveTab] = useState<'parts' | 'gallery'>('parts');

  const sortedParts = useMemo(
    () =>
      [...(collection.parts ?? [])].sort((a, b) =>
        (a.release_date || '9999').localeCompare(b.release_date || '9999')
      ),
    [collection.parts]
  );

  const partsMap = useMemo(() => {
    const map = new Map<number, TMDBMovie>();
    sortedParts.forEach((m) => map.set(m.id, m));
    return map;
  }, [sortedParts]);

  const cardItems = useMemo<MediaCardData[]>(
    () =>
      sortedParts.map((movie, idx) => ({
        id: movie.id,
        media_type: 'movie',
        title: movie.title,
        poster_path: movie.poster_path,
        vote_average: movie.vote_average ?? 0,
        dateLabel: movie.release_date?.slice(0, 4) || 'TBA',
        badge: `Part ${idx + 1}`,
      })),
    [sortedParts]
  );

  const favoriteIds = useMemo(
    () => new Set(favorites.filter((f) => f.type === 'movie').map((f) => f.id)),
    [favorites]
  );
  const watchedIds = useMemo(
    () => new Set(alreadyWatched.filter((w) => w.type === 'movie').map((w) => w.id)),
    [alreadyWatched]
  );
  const watchlistIds = useMemo(
    () => new Set(watchlist.filter((w) => w.type === 'movie').map((w) => w.id)),
    [watchlist]
  );

  const handleToggleFavorite = useCallback(
    (id: number) => {
      const movie = partsMap.get(id);
      if (!movie) return;
      if (favoriteIds.has(id)) removeFavorite(id, 'movie');
      else
        addFavorite({
          id: movie.id,
          type: 'movie',
          title: movie.title,
          poster_path: movie.poster_path,
          overview: movie.overview,
          vote_average: movie.vote_average,
          date: movie.release_date,
        });
    },
    [partsMap, favoriteIds, addFavorite, removeFavorite]
  );

  const handleToggleWatched = useCallback(
    (id: number) => {
      const movie = partsMap.get(id);
      if (!movie) return;
      if (watchedIds.has(id)) removeFromAlreadyWatched(id, 'movie');
      else
        addToAlreadyWatched({
          id: movie.id,
          type: 'movie',
          title: movie.title,
          poster_path: movie.poster_path,
          addedAt: Date.now(),
        });
    },
    [partsMap, watchedIds, addToAlreadyWatched, removeFromAlreadyWatched]
  );

  const handleToggleWatchlist = useCallback(
    (id: number) => {
      const movie = partsMap.get(id);
      if (!movie) return;
      if (watchlistIds.has(id)) removeFromWatchlist(id, 'movie');
      else
        addToWatchlist({
          id: movie.id,
          type: 'movie',
          title: movie.title,
          poster_path: movie.poster_path,
          addedAt: Date.now(),
        });
    },
    [partsMap, watchlistIds, addToWatchlist, removeFromWatchlist]
  );

  const backdropUrl = getTMDBImageUrl(collection.backdrop_path, 'w780');
  const posterUrl = getTMDBImageUrl(collection.poster_path, 'w342');

  const gallerySections: GallerySection[] = [
    {
      id: 'backdrops',
      label: 'Backdrops',
      aspect: 'video',
      images: collection.images?.backdrops ?? [],
    },
    {
      id: 'posters',
      label: 'Posters',
      aspect: 'poster',
      images: collection.images?.posters ?? [],
    },
  ];
  const totalGalleryCount = gallerySections.reduce((acc, s) => acc + s.images.length, 0);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="w-full">
        {backdropUrl && (
          <div className="relative h-[320px] sm:h-[380px] w-full overflow-hidden">
            <Image src={backdropUrl} alt={collection.name} fill className="object-cover" priority />
            <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/40 to-background" />
          </div>
        )}

        <div
          className={`container mx-auto px-4 ${backdropUrl ? '-mt-28' : 'pt-8'} relative z-10 pb-12 space-y-8`}
        >
          <Button asChild variant="ghost" size="sm" className="gap-2">
            <Link href="/">
              <ArrowLeft className="w-4 h-4" /> Back
            </Link>
          </Button>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 sm:gap-8">
            {posterUrl && (
              <div className="md:col-span-1">
                <Image
                  src={posterUrl}
                  alt={collection.name}
                  width={300}
                  height={450}
                  className="rounded-xl shadow-2xl w-44 sm:w-56 md:w-full mx-auto h-auto"
                />
              </div>
            )}
            <div className={posterUrl ? 'md:col-span-3 space-y-4' : 'md:col-span-4 space-y-4'}>
              <h1 className="text-3xl sm:text-4xl font-bold">{collection.name}</h1>
              <p className="text-sm text-muted-foreground">
                {sortedParts.length} {sortedParts.length === 1 ? 'Movie' : 'Movies'} in this collection
              </p>
              {collection.overview && (
                <p className="text-muted-foreground leading-relaxed max-w-3xl">
                  {collection.overview}
                </p>
              )}
            </div>
          </div>

          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'parts' | 'gallery')}>
            <TabsList className="rounded-2xl p-1 gap-1" style={{ background: 'rgba(255,255,255,0.07)' }}>
              <TabsTrigger
                value="parts"
                className="rounded-xl gap-1.5 data-[state=active]:bg-[#007AFF] data-[state=active]:text-white"
              >
                <Film className="w-4 h-4" />
                Movies ({sortedParts.length})
              </TabsTrigger>
              <TabsTrigger
                value="gallery"
                className="rounded-xl gap-1.5 data-[state=active]:bg-[#007AFF] data-[state=active]:text-white"
              >
                <Images className="w-4 h-4" />
                Image Gallery ({totalGalleryCount})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="parts" className="mt-6">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
                {cardItems.map((item, idx) => (
                  <MediaCard
                    key={item.id}
                    item={item}
                    isFav={favoriteIds.has(item.id)}
                    isWatched={watchedIds.has(item.id)}
                    inWatchlist={watchlistIds.has(item.id)}
                    priority={idx < 4}
                    onToggleFavorite={handleToggleFavorite}
                    onToggleWatched={handleToggleWatched}
                    onToggleWatchlist={handleToggleWatchlist}
                  />
                ))}
              </div>
            </TabsContent>

            <TabsContent value="gallery" className="mt-6">
              <ImageGallery
                sections={gallerySections}
                emptyMessage="No collection images available."
              />
            </TabsContent>
          </Tabs>
        </div>
      </main>
      <ScrollToTopButton />
    </div>
  );
}
