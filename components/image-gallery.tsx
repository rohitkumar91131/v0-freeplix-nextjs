'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, X, ExternalLink, ImageIcon } from '@/components/icons';
import { useMovieTheme } from '@/components/movie-theme-scope';
import type { TMDBImageAsset } from '@/lib/tmdb';

const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';

export interface GallerySection {
  id: string;
  label: string;
  aspect: 'video' | 'poster' | 'logo';
  images: Array<TMDBImageAsset & { caption?: string }>;
}

interface ImageGalleryProps {
  sections: GallerySection[];
  emptyMessage?: string;
}

export default function ImageGallery({
  sections,
  emptyMessage = 'No images available in this gallery yet.',
}: ImageGalleryProps) {
  const { isActive: isMovieThemed } = useMovieTheme();
  const nonEmptySections = useMemo(
    () => sections.filter((section) => section.images.length > 0),
    [sections]
  );

  const [activeSectionId, setActiveSectionId] = useState<string>(
    nonEmptySections[0]?.id ?? ''
  );
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [visibleCount, setVisibleCount] = useState(24);

  useEffect(() => {
    if (!nonEmptySections.some((s) => s.id === activeSectionId)) {
      setActiveSectionId(nonEmptySections[0]?.id ?? '');
    }
  }, [nonEmptySections, activeSectionId]);

  useEffect(() => {
    setVisibleCount(24);
    setLightboxIndex(null);
  }, [activeSectionId]);

  const activeSection =
    nonEmptySections.find((s) => s.id === activeSectionId) ?? nonEmptySections[0];
  const images = activeSection?.images ?? [];
  const displayedImages = images.slice(0, visibleCount);

  const closeLightbox = useCallback(() => setLightboxIndex(null), []);
  const showPrev = useCallback(() => {
    setLightboxIndex((prev) =>
      prev === null ? null : (prev - 1 + images.length) % images.length
    );
  }, [images.length]);
  const showNext = useCallback(() => {
    setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % images.length));
  }, [images.length]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') showPrev();
      else if (e.key === 'ArrowRight') showNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, closeLightbox, showPrev, showNext]);

  if (nonEmptySections.length === 0) {
    return (
      <div className="text-center py-10 text-muted-foreground text-sm flex flex-col items-center gap-2">
        <ImageIcon className="w-8 h-8 opacity-40" />
        <p>{emptyMessage}</p>
      </div>
    );
  }

  const gridClass =
    activeSection.aspect === 'poster'
      ? 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4'
      : activeSection.aspect === 'logo'
        ? 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4'
        : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4';

  const thumbSize = activeSection.aspect === 'poster' ? 'w342' : 'w500';
  const currentLightboxImage =
    lightboxIndex !== null ? images[lightboxIndex] ?? null : null;

  return (
    <div className="space-y-4">
      {/* Sub-category pills when multiple image groups exist */}
      {nonEmptySections.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {nonEmptySections.map((section) => {
            const isActive = section.id === activeSection.id;
            return (
              <Button
                key={section.id}
                size="sm"
                variant={isActive ? 'default' : 'outline'}
                onClick={() => setActiveSectionId(section.id)}
                className={`rounded-full text-xs ${
                  isActive
                    ? isMovieThemed
                      ? 'movie-accent-btn movie-theme-transition'
                      : 'bg-[#007AFF] hover:bg-[#0062cc] text-white border-[#007AFF]'
                    : isMovieThemed
                      ? 'movie-surface-chip hover:border-primary/65 movie-theme-transition'
                      : 'border-white/10 bg-white/5 text-white/75 hover:text-white'
                }`}
              >
                {section.label} ({section.images.length})
              </Button>
            );
          })}
        </div>
      )}

      {/* Thumbnails Grid */}
      <div className={gridClass}>
        {displayedImages.map((img, index) => {
          const thumbUrl = `${TMDB_IMAGE_BASE}/${thumbSize}${img.file_path}`;
          const aspectClass =
            activeSection.aspect === 'poster'
              ? 'aspect-[2/3]'
              : activeSection.aspect === 'logo'
                ? 'aspect-video bg-zinc-900/90 p-4 flex items-center justify-center'
                : 'aspect-video';

          return (
            <button
              key={`${img.file_path}-${index}`}
              type="button"
              onClick={() => setLightboxIndex(index)}
              className={`group relative w-full ${aspectClass} rounded-xl overflow-hidden border transition-transform duration-200 hover:-translate-y-0.5 text-left media-card-contain ${
                isMovieThemed
                  ? activeSection.aspect === 'logo'
                    ? 'border-border hover:border-primary/75 movie-theme-transition'
                    : 'border-border bg-secondary/40 hover:border-primary/75 movie-theme-transition'
                  : 'border-white/10 bg-zinc-900 hover:border-blue-500/60'
              }`}
            >
              <img
                src={thumbUrl}
                alt={img.caption || `${activeSection.label} ${index + 1}`}
                loading="lazy"
                decoding="async"
                className={
                  activeSection.aspect === 'logo'
                    ? 'max-h-full max-w-full object-contain'
                    : 'w-full h-full object-cover md:group-hover:scale-105 transition-transform duration-300'
                }
              />
              {img.caption && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-2.5 py-2">
                  <p className="text-[11px] font-medium text-white line-clamp-1">{img.caption}</p>
                </div>
              )}
              {!img.caption && img.width > 0 && img.height > 0 && (
                <div className="absolute bottom-2 right-2 bg-black/75 px-1.5 py-0.5 rounded text-[10px] text-white/80 opacity-0 group-hover:opacity-100 transition-opacity">
                  {img.width}×{img.height}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {images.length > visibleCount && (
        <div className="flex justify-center pt-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setVisibleCount((prev) => prev + 24)}
            className={`rounded-full ${
              isMovieThemed ? 'movie-surface-chip hover:border-primary/70 movie-theme-transition' : ''
            }`}
          >
            Load More ({images.length - visibleCount} remaining)
          </Button>
        </div>
      )}

      {/* Fullscreen Lightbox */}
      {currentLightboxImage && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-3 sm:p-6"
          onClick={closeLightbox}
          role="dialog"
          aria-modal="true"
          aria-label="Image viewer"
        >
          {/* Top toolbar */}
          <div
            className="w-full max-w-6xl flex items-center justify-between gap-4 pb-3 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 text-xs sm:text-sm text-white/75">
              <span className="font-semibold text-white">
                {lightboxIndex + 1} / {images.length}
              </span>
              {currentLightboxImage.width > 0 && currentLightboxImage.height > 0 && (
                <span>
                  {currentLightboxImage.width} × {currentLightboxImage.height}
                </span>
              )}
              {currentLightboxImage.caption && (
                <span className="hidden sm:inline text-white/90 truncate max-w-xs">
                  • {currentLightboxImage.caption}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                asChild
                size="sm"
                variant="outline"
                className={`rounded-full gap-1.5 ${
                  isMovieThemed
                    ? 'movie-accent-btn'
                    : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <a
                  href={`${TMDB_IMAGE_BASE}/original${currentLightboxImage.file_path}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Original HD <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </Button>
              <Button
                size="icon"
                variant="ghost"
                onClick={closeLightbox}
                className="rounded-full text-white hover:bg-white/15"
                aria-label="Close lightbox"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>
          </div>

          {/* Image Stage */}
          <div
            className="relative flex-1 w-full max-w-6xl flex items-center justify-center min-h-0"
            onClick={(e) => e.stopPropagation()}
          >
            {images.length > 1 && (
              <Button
                size="icon"
                variant="ghost"
                onClick={showPrev}
                className="absolute left-1 sm:left-3 z-10 h-10 w-10 rounded-full bg-black/70 hover:bg-black/90 text-white border border-white/15"
                aria-label="Previous image"
              >
                <ChevronLeft className="w-6 h-6" />
              </Button>
            )}

            <img
              src={`${TMDB_IMAGE_BASE}/w1280${currentLightboxImage.file_path}`}
              alt={currentLightboxImage.caption || activeSection.label}
              className="max-h-[78vh] max-w-full object-contain rounded-lg shadow-2xl"
            />

            {images.length > 1 && (
              <Button
                size="icon"
                variant="ghost"
                onClick={showNext}
                className="absolute right-1 sm:right-3 z-10 h-10 w-10 rounded-full bg-black/70 hover:bg-black/90 text-white border border-white/15"
                aria-label="Next image"
              >
                <ChevronRight className="w-6 h-6" />
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
