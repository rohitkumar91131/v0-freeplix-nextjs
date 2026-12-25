'use client';

import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';

interface LazyPosterImageProps {
  posterPath: string | null | undefined;
  alt: string;
  priority?: boolean;
  className?: string;
}

const LazyPosterImage = React.memo(function LazyPosterImage({
  posterPath,
  alt,
  priority = false,
  className = '',
}: LazyPosterImageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [shouldLoad, setShouldLoad] = useState(priority);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (priority || shouldLoad || !posterPath) return;
    const node = containerRef.current;
    if (!node) return;

    if (typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '350px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [priority, shouldLoad, posterPath]);

  useEffect(() => {
    if (!shouldLoad) return;
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
      img.style.opacity = '1';
    }
  }, [shouldLoad, posterPath]);

  const handleLoad = () => {
    setLoaded(true);
    const img = imgRef.current;
    if (!img) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      img.style.opacity = '1';
      return;
    }
    gsap.fromTo(
      img,
      { opacity: 0.35 },
      {
        opacity: 1,
        duration: 0.2,
        ease: 'power2.out',
        overwrite: 'auto',
        clearProps: 'opacity',
      }
    );
  };

  if (!posterPath) {
    return (
      <div className="w-full h-full flex items-center justify-center text-muted-foreground text-xs sm:text-sm bg-zinc-900">
        No Image
      </div>
    );
  }

  const normalizedPath = posterPath.startsWith('/') ? posterPath : `/${posterPath}`;
  const src185 = `${TMDB_IMAGE_BASE}/w185${normalizedPath}`;
  const src342 = `${TMDB_IMAGE_BASE}/w342${normalizedPath}`;

  return (
    <div ref={containerRef} className="relative w-full h-full bg-zinc-900/90 overflow-hidden">
      {!loaded && (
        <div
          className="absolute inset-0 bg-gradient-to-br from-zinc-800/80 via-zinc-900 to-zinc-800/80"
          aria-hidden="true"
        />
      )}
      {shouldLoad && (
        <img
          ref={imgRef}
          src={src342}
          srcSet={`${src185} 185w, ${src342} 342w`}
          sizes="(max-width: 767px) 46vw, (max-width: 1023px) 31vw, 23vw"
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : 'low'}
          onLoad={handleLoad}
          style={{ opacity: loaded ? 1 : 0 }}
          className={`w-full h-full object-cover ${className}`}
        />
      )}
    </div>
  );
});

export default LazyPosterImage;
