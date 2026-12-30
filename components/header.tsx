'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import gsap from 'gsap';
import { useAppStore } from '@/lib/store';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { signOut, useSession } from 'next-auth/react';
import {
  Home,
  Heart,
  History,
  LogOut,
  LogIn,
  Shield,
  User,
  CheckCircle,
  Bookmark,
  LoaderIcon,
  Sparkles,
  Settings,
  ChevronRight,
} from '@/components/icons';
import AppleSearchBar, { AppleSearchBarHandle } from '@/components/apple-search-bar';
import CurrentlyWatchingDock from '@/components/currently-watching-dock';
import { useMovieTheme } from '@/components/movie-theme-scope';
import { ENABLE_AI_FEATURES } from '@/lib/features';
import { resetSyncGuard } from '@/lib/sync-guard';

interface HeaderProps {
  onSearch?: (query: string) => void;
}

type NavLink = {
  href: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement> & { strokeWidth?: number }>;
  label: string;
  description: string;
  color: string;
  countKey?: 'favorites' | 'watchlist' | 'watchHistory' | 'alreadyWatched';
  desktopHidden?: boolean;
};

const NAV_LINKS: NavLink[] = [
  ...(ENABLE_AI_FEATURES
    ? [
        {
          href: '/ai',
          icon: Sparkles,
          label: 'AI Discovery',
          description: 'Ask Groq AI for movie picks & vibes',
          color: '#60A5FA',
        },
      ]
    : []),
  {
    href: '/favorites',
    icon: Heart,
    label: 'Favorites',
    description: 'Movies & shows you loved',
    color: '#FF375F',
    countKey: 'favorites',
  },
  {
    href: '/watchlist',
    icon: Bookmark,
    label: 'Watchlist',
    description: 'Saved to watch later',
    color: '#BF5AF2',
    countKey: 'watchlist',
  },
  {
    href: '/history',
    icon: History,
    label: 'History',
    description: 'Recently watched titles',
    color: '#0A84FF',
    countKey: 'watchHistory',
  },
  {
    href: '/watched',
    icon: CheckCircle,
    label: 'Watched',
    description: 'Completed movies & series',
    color: '#30D158',
    countKey: 'alreadyWatched',
  },
  {
    href: '/settings',
    icon: Settings,
    label: 'Settings',
    description: 'Customize feed & preferences',
    color: '#A1A1AA',
    desktopHidden: true,
  },
  {
    href: '/disclaimer',
    icon: Shield,
    label: 'Disclaimer',
    description: 'Credits & legal info',
    color: '#FF9F0A',
  },
];

export default function Header({ onSearch }: HeaderProps) {
  const pathname = usePathname();
  const { isActive: isMovieThemed } = useMovieTheme();
  const { data: session, status } = useSession();
  const { resetUserData, favorites, watchlist, watchHistory, alreadyWatched } = useAppStore();
  const [hasAvatarLoadError, setHasAvatarLoadError] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isMenuMounted, setIsMenuMounted] = useState(false);

  // Refs forwarded to AppleSearchBar for GSAP animations
  const headerRef = useRef<HTMLElement>(null);
  const logoRef = useRef<HTMLAnchorElement>(null);
  const rightControlsRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const searchBarRef = useRef<AppleSearchBarHandle>(null);

  // Refs for GSAP top-to-bottom menu drawer & morphing hamburger lines
  const menuScrimRef = useRef<HTMLDivElement>(null);
  const menuPanelRef = useRef<HTMLDivElement>(null);
  const menuTimelineRef = useRef<gsap.core.Timeline | null>(null);
  const lineTopRef = useRef<HTMLSpanElement>(null);
  const lineMidRef = useRef<HTMLSpanElement>(null);
  const lineBotRef = useRef<HTMLSpanElement>(null);
  const isMenuOpenRef = useRef(false);

  const counts = {
    favorites: favorites.length,
    watchlist: watchlist.length,
    watchHistory: watchHistory.length,
    alreadyWatched: alreadyWatched.length,
  };

  // Morph hamburger icon lines <-> X smoothly via GSAP
  const animateMenuButton = useCallback((open: boolean) => {
    const top = lineTopRef.current;
    const mid = lineMidRef.current;
    const bot = lineBotRef.current;
    if (!top || !mid || !bot) return;

    if (open) {
      gsap.to(top, { y: 5, rotate: 45, duration: 0.28, ease: 'power3.out' });
      gsap.to(mid, { opacity: 0, scaleX: 0.3, duration: 0.18, ease: 'power2.in' });
      gsap.to(bot, { y: -5, rotate: -45, duration: 0.28, ease: 'power3.out' });
    } else {
      gsap.to(top, { y: 0, rotate: 0, duration: 0.26, ease: 'power3.out' });
      gsap.to(mid, { opacity: 1, scaleX: 1, duration: 0.24, delay: 0.06, ease: 'power3.out' });
      gsap.to(bot, { y: 0, rotate: 0, duration: 0.26, ease: 'power3.out' });
    }
  }, []);

  const openMenu = useCallback(() => {
    if (isMenuOpenRef.current) return;
    if (searchBarRef.current?.isOpen) {
      searchBarRef.current.closeSearch();
    }
    isMenuOpenRef.current = true;
    setIsMenuOpen(true);
    setIsMenuMounted(true);
    animateMenuButton(true);
  }, [animateMenuButton]);

  const closeMenu = useCallback(() => {
    if (!isMenuOpenRef.current) return;
    isMenuOpenRef.current = false;
    setIsMenuOpen(false);
    animateMenuButton(false);

    const panel = menuPanelRef.current;
    const scrim = menuScrimRef.current;
    menuTimelineRef.current?.kill();

    if (!panel || !scrim) {
      setIsMenuMounted(false);
      return;
    }

    const items = panel.querySelectorAll('.gsap-menu-item');
    const tl = gsap.timeline({
      onComplete: () => {
        setIsMenuMounted(false);
      },
    });
    menuTimelineRef.current = tl;

    if (items.length) {
      tl.to(items, {
        opacity: 0,
        y: -10,
        duration: 0.18,
        stagger: { each: 0.02, from: 'end' },
        ease: 'power2.in',
      });
    }

    tl.to(
      panel,
      {
        clipPath: 'inset(0% 0% 100% 0%)',
        y: -12,
        opacity: 0,
        duration: 0.28,
        ease: 'power3.inOut',
      },
      items.length ? '-=0.1' : 0
    );

    tl.to(scrim, { opacity: 0, duration: 0.24, ease: 'power2.out' }, '-=0.22');
  }, [animateMenuButton]);

  const toggleMenu = useCallback(() => {
    if (isMenuOpenRef.current) closeMenu();
    else openMenu();
  }, [openMenu, closeMenu]);

  // Play top-to-bottom GSAP reveal once the menu mounts
  useEffect(() => {
    if (!isMenuMounted || !isMenuOpen) return;
    const panel = menuPanelRef.current;
    const scrim = menuScrimRef.current;
    if (!panel || !scrim) return;

    menuTimelineRef.current?.kill();

    const items = panel.querySelectorAll('.gsap-menu-item');
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      gsap.set(scrim, { opacity: 1 });
      gsap.set(panel, { clipPath: 'inset(0% 0% 0% 0%)', y: 0, opacity: 1 });
      gsap.set(items, { opacity: 1, y: 0 });
      return;
    }

    const tl = gsap.timeline();
    menuTimelineRef.current = tl;

    tl.fromTo(scrim, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power2.out' }, 0);

    tl.fromTo(
      panel,
      { clipPath: 'inset(0% 0% 100% 0%)', y: -16, opacity: 0.35 },
      {
        clipPath: 'inset(0% 0% 0% 0%)',
        y: 0,
        opacity: 1,
        duration: 0.44,
        ease: 'power4.out',
      },
      0.02
    );

    if (items.length) {
      tl.fromTo(
        items,
        { opacity: 0, y: -14, scale: 0.98 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.34,
          stagger: 0.04,
          ease: 'power3.out',
          clearProps: 'transform',
        },
        0.1
      );
    }
  }, [isMenuMounted, isMenuOpen]);

  // Lock body scroll while menu is open
  useEffect(() => {
    if (!isMenuMounted) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isMenuMounted]);

  // Close menu on Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isMenuOpenRef.current) {
        closeMenu();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeMenu]);

  // Close menu automatically when navigating to a new route
  useEffect(() => {
    if (isMenuOpenRef.current) {
      closeMenu();
    }
  }, [pathname, closeMenu]);

  const handleSearchOpenChange = useCallback(
    (open: boolean) => {
      setIsSearchOpen(open);
      if (open && isMenuOpenRef.current) {
        closeMenu();
      }
    },
    [closeMenu]
  );

  const handleLogout = async () => {
    closeMenu();
    resetSyncGuard();
    resetUserData();
    if (!session) return;
    await signOut({ callbackUrl: '/' });
  };

  return (
    <>
      {/* ── Full-screen blur overlay (driven by GSAP via AppleSearchBar) ── */}
      <div
        ref={overlayRef}
        className="fixed inset-0 z-40 bg-black/45"
        style={{
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          display: 'none',
          opacity: 0,
          pointerEvents: isSearchOpen ? 'auto' : 'none',
        }}
        onClick={() => searchBarRef.current?.closeSearch()}
        aria-hidden="true"
      />

      <header
        ref={headerRef}
        className={`sticky top-0 z-50 border-b md:backdrop-blur-xl md:backdrop-saturate-150 ${
          isMovieThemed
            ? 'border-border/80 bg-[color-mix(in_srgb,var(--background)_95%,transparent)] md:bg-[color-mix(in_srgb,var(--background)_82%,transparent)] movie-theme-transition'
            : 'border-white/10 bg-[#0d0d0d]/95 md:bg-[#0d0d0d]/80'
        }`}
      >
        <div className="relative container mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* ── Left: Brand Logo ── */}
          <Link
            ref={logoRef}
            href="/"
            aria-hidden={isSearchOpen}
            tabIndex={isSearchOpen ? -1 : undefined}
            className={`flex items-center gap-2.5 flex-none group ${isSearchOpen ? 'pointer-events-none' : ''}`}
          >
            <img
              src="https://res.cloudinary.com/dkaxd3wha/image/upload/v1777030040/1_wyfico.png"
              alt="FreePlix Logo"
              className="h-9 w-9 rounded-xl shadow-md ring-1 ring-white/10 group-hover:scale-105 transition-transform duration-200"
            />
            <span
              className={`text-[17px] font-bold tracking-tight ${
                isMovieThemed ? 'text-foreground' : 'text-white'
              }`}
            >
              Free
              <span className={isMovieThemed ? 'movie-themed-link' : 'text-[#0A84FF]'}>
                Plix
              </span>
            </span>
          </Link>

          {/* ── Right: Desktop Nav + Search + Profile + GSAP Menu Button ── */}
          <div className="flex items-center gap-2 sm:gap-2.5 flex-none">
            {/* GSAP-powered Search Bar */}
            <AppleSearchBar
              ref={searchBarRef}
              onSearchSubmit={onSearch}
              onOpenChange={handleSearchOpenChange}
              logoRef={logoRef as React.RefObject<HTMLElement | null>}
              navLinksRef={rightControlsRef as React.RefObject<HTMLElement | null>}
              overlayRef={overlayRef}
            />

            <div
              ref={rightControlsRef}
              aria-hidden={isSearchOpen}
              className={`flex items-center gap-1.5 sm:gap-2 flex-none ${isSearchOpen ? 'pointer-events-none' : ''}`}
            >
              {/* Desktop spacious inline nav links */}
              <nav className="hidden lg:flex items-center gap-1 mr-1">
                {NAV_LINKS.filter((item) => !item.desktopHidden).map(
                  ({ href, icon: Icon, label, color }) => {
                    const isActive = pathname === href;
                    return (
                      <Link
                        key={href}
                        href={href}
                        className={`group relative flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-all duration-200 ${
                          isMovieThemed
                            ? isActive
                              ? 'bg-secondary text-foreground shadow-sm'
                              : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60'
                            : isActive
                              ? 'bg-white/12 text-white shadow-sm'
                              : 'text-white/65 hover:text-white hover:bg-white/[0.08]'
                        }`}
                      >
                        <Icon
                          className="w-[18px] h-[18px] shrink-0 transition-transform duration-200 group-hover:scale-110"
                          strokeWidth={1.75}
                          style={{ color: isActive ? color : undefined }}
                        />
                        <span className="whitespace-nowrap">{label}</span>
                      </Link>
                    );
                  }
                )}
              </nav>

              {/* Auth action / Profile */}
              {status === 'loading' ? (
                <div className="flex items-center justify-center w-9 h-9">
                  <LoaderIcon
                    className={`w-5 h-5 animate-spin ${
                      isMovieThemed ? 'text-muted-foreground' : 'text-white/60'
                    }`}
                    strokeWidth={1.75}
                  />
                </div>
              ) : session ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label="Account menu"
                      className={`flex items-center justify-center w-9 h-9 rounded-full ring-1 transition-all duration-200 ${
                        isMovieThemed
                          ? 'bg-secondary/65 hover:bg-secondary ring-border'
                          : 'bg-white/[0.06] hover:bg-white/15 ring-white/10'
                      }`}
                    >
                      {session.user?.image && !hasAvatarLoadError ? (
                        <Image
                          src={session.user.image}
                          alt={session.user.name || session.user.email || 'User avatar'}
                          width={30}
                          height={30}
                          className="h-7 w-7 rounded-full object-cover"
                          onError={() => setHasAvatarLoadError(true)}
                        />
                      ) : (
                        <User
                          className={`w-4 h-4 ${
                            isMovieThemed ? 'text-foreground/85' : 'text-white/75'
                          }`}
                          strokeWidth={1.75}
                        />
                      )}
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className={`rounded-2xl shadow-2xl min-w-[200px] ${
                      isMovieThemed ? 'border-border' : 'border-white/10'
                    }`}
                    style={{
                      background: isMovieThemed
                        ? 'color-mix(in srgb, var(--popover) 95%, transparent)'
                        : 'rgba(22,22,26,0.97)',
                      backdropFilter: 'blur(32px)',
                      WebkitBackdropFilter: 'blur(32px)',
                    }}
                  >
                    <DropdownMenuItem
                      disabled
                      className={`text-xs ${isMovieThemed ? 'text-muted-foreground' : 'text-white/65'}`}
                    >
                      <User className="w-4 h-4 mr-2" strokeWidth={1.75} />
                      <span className="truncate">{session.user?.name || session.user?.email || 'Signed-in account'}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/settings" className="cursor-pointer">
                        <Settings className="w-4 h-4 mr-2" strokeWidth={1.75} />
                        Settings
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleLogout} className="text-red-400 cursor-pointer">
                      <LogOut className="w-4 h-4 mr-2" strokeWidth={1.75} />
                      Logout
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <Button
                  asChild
                  size="sm"
                  className={`h-9 px-4 rounded-full font-medium text-xs sm:text-sm ${
                    isMovieThemed
                      ? 'movie-accent-btn movie-theme-transition'
                      : 'bg-[#0A84FF] hover:bg-[#0071E3] text-white'
                  }`}
                >
                  <Link href="/login">Login</Link>
                </Button>
              )}

              {/* GSAP Animated Menu Button (Hamburger <-> X) */}
              <button
                type="button"
                onClick={toggleMenu}
                aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={isMenuOpen}
                className={`relative flex items-center justify-center w-9 h-9 rounded-full border transition-colors duration-200 ${
                  isMovieThemed
                    ? isMenuOpen
                      ? 'bg-secondary border-primary/50 text-foreground'
                      : 'bg-secondary/65 border-border text-foreground/85 hover:text-foreground hover:bg-secondary'
                    : isMenuOpen
                      ? 'bg-white/15 border-white/20 text-white'
                      : 'bg-white/[0.06] border-white/10 text-white/80 hover:text-white hover:bg-white/12'
                }`}
              >
                <span className="flex flex-col items-center justify-center w-4 h-4 gap-[3.5px]">
                  <span
                    ref={lineTopRef}
                    className="block w-4 h-[1.75px] rounded-full bg-current origin-center"
                  />
                  <span
                    ref={lineMidRef}
                    className="block w-3 h-[1.75px] rounded-full bg-current origin-center self-end"
                  />
                  <span
                    ref={lineBotRef}
                    className="block w-4 h-[1.75px] rounded-full bg-current origin-center"
                  />
                </span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ── GSAP Top-to-Bottom Smooth Dropdown Menu ── */}
      {isMenuMounted && (
        <>
          {/* Dimmed backdrop */}
          <div
            ref={menuScrimRef}
            onClick={closeMenu}
            className="fixed inset-0 top-16 z-40 bg-black/65 backdrop-blur-md"
            style={{ opacity: 0 }}
            aria-hidden="true"
          />

          {/* Top-to-bottom sliding glass drawer */}
          <div
            ref={menuPanelRef}
            role="dialog"
            aria-label="Navigation menu"
            className={`fixed left-0 right-0 top-16 z-40 border-b shadow-[0_24px_60px_rgba(0,0,0,0.8)] rounded-b-3xl max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain ${
              isMovieThemed
                ? 'bg-[color-mix(in_srgb,var(--card)_98%,transparent)] border-border text-foreground'
                : 'bg-[#111114]/98 border-white/10'
            }`}
            style={{ clipPath: 'inset(0% 0% 100% 0%)', opacity: 0 }}
          >
            <div className="container mx-auto px-4 sm:px-6 py-4 sm:py-5 max-w-2xl space-y-2">
              <p
                className={`gsap-menu-item px-3 pb-1 text-[11px] font-semibold uppercase tracking-widest ${
                  isMovieThemed ? 'text-muted-foreground' : 'text-white/40'
                }`}
              >
                Explore FreePlix
              </p>

              {/* Home Link */}
              <Link
                href="/"
                onClick={closeMenu}
                className={`gsap-menu-item flex items-center gap-3.5 px-3.5 py-3 rounded-2xl transition-colors ${
                  isMovieThemed
                    ? pathname === '/'
                      ? 'bg-secondary text-foreground'
                      : 'hover:bg-secondary/65 active:bg-secondary text-foreground/90'
                    : pathname === '/'
                      ? 'bg-white/12 text-white'
                      : 'hover:bg-white/[0.06] active:bg-white/10 text-white/85'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ring-1 ${
                    isMovieThemed
                      ? 'bg-primary/15 movie-themed-link ring-primary/30'
                      : 'bg-[#0A84FF]/15 text-[#0A84FF] ring-[#0A84FF]/25'
                  }`}
                >
                  <Home className="w-[18px] h-[18px]" strokeWidth={1.75} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold leading-tight">Home</p>
                  <p
                    className={`text-xs truncate mt-0.5 ${
                      isMovieThemed ? 'text-muted-foreground' : 'text-white/45'
                    }`}
                  >
                    New releases, Movies, Shows &amp; For You
                  </p>
                </div>
                <ChevronRight
                  className={`w-4 h-4 shrink-0 ${
                    isMovieThemed ? 'text-muted-foreground/70' : 'text-white/30'
                  }`}
                />
              </Link>

              {/* Main Navigation Links */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {NAV_LINKS.map(({ href, icon: Icon, label, description, color, countKey }) => {
                  const isActive = pathname === href;
                  const count = countKey ? counts[countKey] : 0;
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={closeMenu}
                      className={`gsap-menu-item flex items-center gap-3.5 px-3.5 py-3 rounded-2xl transition-colors ${
                        isMovieThemed
                          ? isActive
                            ? 'bg-secondary text-foreground'
                            : 'hover:bg-secondary/65 active:bg-secondary text-foreground/90'
                          : isActive
                            ? 'bg-white/12 text-white'
                            : 'hover:bg-white/[0.06] active:bg-white/10 text-white/85'
                      }`}
                    >
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          background: `${color}1f`,
                          color,
                          boxShadow: `inset 0 0 0 1px ${color}33`,
                        }}
                      >
                        <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold leading-tight">{label}</p>
                        <p
                          className={`text-xs truncate mt-0.5 ${
                            isMovieThemed ? 'text-muted-foreground' : 'text-white/45'
                          }`}
                        >
                          {description}
                        </p>
                      </div>
                      {count > 0 ? (
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                            isMovieThemed
                              ? 'bg-secondary text-foreground/85'
                              : 'bg-white/10 text-white/75'
                          }`}
                        >
                          {count}
                        </span>
                      ) : (
                        <ChevronRight
                          className={`w-4 h-4 shrink-0 ${
                            isMovieThemed ? 'text-muted-foreground/70' : 'text-white/30'
                          }`}
                        />
                      )}
                    </Link>
                  );
                })}
              </div>

              {/* Account footer row */}
              <div
                className={`gsap-menu-item pt-2 mt-2 border-t ${
                  isMovieThemed ? 'border-border' : 'border-white/10'
                }`}
              >
                {session ? (
                  <div
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border ${
                      isMovieThemed
                        ? 'bg-secondary/50 border-border'
                        : 'bg-white/[0.04] border-white/[0.07]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {session.user?.image && !hasAvatarLoadError ? (
                        <Image
                          src={session.user.image}
                          alt={session.user.name || session.user.email || 'User avatar'}
                          width={34}
                          height={34}
                          className="h-8.5 w-8.5 rounded-full object-cover ring-1 ring-white/20 shrink-0"
                          onError={() => setHasAvatarLoadError(true)}
                        />
                      ) : (
                        <div className="w-8.5 h-8.5 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                          <User className="w-4 h-4 text-white/75" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium truncate ${
                            isMovieThemed ? 'text-foreground' : 'text-white'
                          }`}
                        >
                          {session.user?.name || 'Signed-in user'}
                        </p>
                        {session.user?.email && (
                          <p
                            className={`text-xs truncate ${
                              isMovieThemed ? 'text-muted-foreground' : 'text-white/45'
                            }`}
                          >
                            {session.user.email}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs font-semibold shrink-0 transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Logout
                    </button>
                  </div>
                ) : (
                  <Link
                    href="/login"
                    onClick={closeMenu}
                    className={`flex items-center justify-center gap-2 w-full py-2.5 rounded-2xl text-sm font-semibold transition-colors ${
                      isMovieThemed
                        ? 'movie-accent-btn'
                        : 'bg-[#0A84FF] hover:bg-[#0071E3] text-white'
                    }`}
                  >
                    <LogIn className="w-4 h-4" />
                    Sign in to sync your lists
                  </Link>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {pathname !== '/' &&
        !pathname.startsWith('/player') &&
        !pathname.startsWith('/login') &&
        !pathname.startsWith('/signup') && <CurrentlyWatchingDock showTopBar={false} />}
    </>
  );
}
