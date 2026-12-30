'use client';

import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ArrowUp } from '@/components/icons';
import { useMovieTheme } from '@/components/movie-theme-scope';

export default function ScrollToTopButton() {
  const { isActive: isMovieThemed } = useMovieTheme();
  const [visible, setVisible] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const scrollTweenRef = useRef<gsap.core.Tween | null>(null);

  useEffect(() => {
    let rafId: number | null = null;
    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        setVisible(window.scrollY > 480);
      });
    };

    const cancelTween = () => {
      scrollTweenRef.current?.kill();
      scrollTweenRef.current = null;
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('touchstart', cancelTween, { passive: true });
    window.addEventListener('wheel', cancelTween, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('touchstart', cancelTween);
      window.removeEventListener('wheel', cancelTween);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      cancelTween();
    };
  }, []);

  useEffect(() => {
    const el = btnRef.current;
    if (!el) return;
    gsap.to(el, {
      opacity: visible ? 1 : 0,
      scale: visible ? 1 : 0.8,
      y: visible ? 0 : 12,
      duration: 0.24,
      ease: 'power2.out',
      overwrite: 'auto',
      pointerEvents: visible ? 'auto' : 'none',
    });
  }, [visible]);

  const handleClick = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      window.scrollTo(0, 0);
      return;
    }
    scrollTweenRef.current?.kill();
    const proxy = { y: window.scrollY };
    scrollTweenRef.current = gsap.to(proxy, {
      y: 0,
      duration: 0.6,
      ease: 'power3.out',
      onUpdate: () => {
        window.scrollTo(0, proxy.y);
      },
      onComplete: () => {
        scrollTweenRef.current = null;
      },
    });
  };

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={handleClick}
      aria-label="Scroll back to top"
      style={{ opacity: 0, pointerEvents: 'none' }}
      className={`fixed bottom-5 right-5 z-40 h-11 w-11 rounded-full shadow-lg flex items-center justify-center border ${
        isMovieThemed
          ? 'movie-accent-btn movie-theme-transition'
          : 'bg-[#007AFF] hover:bg-[#0062cc] text-white border-white/15'
      }`}
    >
      <ArrowUp className="w-5 h-5" />
    </button>
  );
}
