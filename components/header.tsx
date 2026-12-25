'use client';

import { useState, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useAppStore } from '@/lib/store';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { signOut, useSession } from 'next-auth/react';
import { Heart, History, LogOut, Shield, User, CheckCircle, Bookmark, LoaderIcon, Sparkles } from '@/components/icons';
import AppleSearchBar, { AppleSearchBarHandle } from '@/components/apple-search-bar';
import { ENABLE_AI_FEATURES } from '@/lib/features';
import { resetSyncGuard } from '@/lib/sync-guard';

interface HeaderProps {
  onSearch?: (query: string) => void;
}

// Nav link definition
type NavLink = {
  href: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement> & { strokeWidth?: number }>;
  label: string;
  color: string;
  hiddenSm?: boolean;
};

const NAV_LINKS: NavLink[] = [
  ...(ENABLE_AI_FEATURES ? [{ href: '/ai', icon: Sparkles, label: 'AI', color: '#60A5FA' }] : []),
  { href: '/favorites',  icon: Heart,        label: 'Favorites',  color: '#FF2D55' },
  { href: '/watchlist',  icon: Bookmark,     label: 'Watchlist',  color: '#BF5AF2' },
  { href: '/history',    icon: History,      label: 'History',    color: '#007AFF' },
  { href: '/watched',    icon: CheckCircle,  label: 'Watched',    color: '#34C759' },
  { href: '/disclaimer', icon: Shield,       label: 'Disclaimer', color: '#FF9500', hiddenSm: true },
];

export default function Header({ onSearch }: HeaderProps) {
  // Extract both data (as session) and status from useSession
  const { data: session, status } = useSession();
  const { resetUserData } = useAppStore();
  const [hasAvatarLoadError, setHasAvatarLoadError] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  // Refs forwarded to AppleSearchBar for GSAP animations
  const logoRef = useRef<HTMLAnchorElement>(null);
  const navLinksRef = useRef<HTMLElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const searchBarRef = useRef<AppleSearchBarHandle>(null);

  const handleLogout = async () => {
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
        className="fixed inset-0 z-40 bg-black/40"
        style={{
          backdropFilter: 'blur(15px)',
          WebkitBackdropFilter: 'blur(15px)',
          display: 'none',
          opacity: 0,
          pointerEvents: isSearchOpen ? 'auto' : 'none',
        }}
        onClick={() => searchBarRef.current?.closeSearch()}
        aria-hidden="true"
      />

      <header
        className="sticky top-0 z-50 border-b border-white/8 bg-[#0d0d0d]/95 md:bg-[#0d0d0d]/75 md:backdrop-blur-xl md:backdrop-saturate-150"
      >
        <div className="relative container mx-auto px-4 py-3 flex items-center gap-3">
          {/* ── Logo ── */}
          <Link
            ref={logoRef}
            href="/"
            aria-hidden={isSearchOpen}
            tabIndex={isSearchOpen ? -1 : undefined}
            className={`flex items-center gap-2 flex-none ${isSearchOpen ? 'pointer-events-none' : ''}`}
          >
            <img
              src="https://res.cloudinary.com/dkaxd3wha/image/upload/v1777030040/1_wyfico.png"
              alt="FreePlix Logo"
              className="h-9 w-9 rounded-xl"
            />
          </Link>

          {/* ── GSAP-powered Search Bar ── */}
          <AppleSearchBar
            ref={searchBarRef}
            onSearchSubmit={onSearch}
            onOpenChange={setIsSearchOpen}
            logoRef={logoRef as React.RefObject<HTMLElement | null>}
            navLinksRef={navLinksRef as React.RefObject<HTMLElement | null>}
            overlayRef={overlayRef}
          />

          {/* ── Nav links (icon-only; hover reveals label) ── */}
          <nav
            ref={navLinksRef}
            aria-hidden={isSearchOpen}
            className={`flex items-center gap-1 flex-none ml-auto ${isSearchOpen ? 'pointer-events-none' : ''}`}
          >
            {NAV_LINKS.map(({ href, icon: Icon, label, color, hiddenSm }) => (
              <Link
                key={href}
                href={href}
                className={`nav-icon-link group relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-white/55 hover:text-white hover:bg-white/8 transition-colors duration-200 ${hiddenSm ? 'hidden md:flex' : 'flex'}`}
              >
                <Icon className="w-[17px] h-[17px] shrink-0" strokeWidth={1.75} />
                {/* Label — hidden by default, slides in on hover via CSS */}
                <span
                  className="nav-label overflow-hidden max-w-0 opacity-0 whitespace-nowrap text-sm font-medium
                    group-hover:max-w-[80px] group-hover:opacity-100
                    transition-[max-width,opacity] duration-200 ease-out"
                  style={{ color }}
                >
                  {label}
                </span>
              </Link>
            ))}

            {/* ── Auth action / Profile ── */}
            {status === 'loading' ? (
              <div className="flex items-center justify-center w-8 h-8 ml-1">
                <LoaderIcon className="w-5 h-5 text-white/60 animate-spin" strokeWidth={1.75} />
              </div>
            ) : session ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center justify-center w-8 h-8 rounded-full hover:bg-white/10 transition-all duration-200 ml-1">
                    {session.user?.image && !hasAvatarLoadError ? (
                      <Image
                        src={session.user.image}
                        alt={session.user.name || session.user.email || 'User avatar'}
                        width={28}
                        height={28}
                        className="h-7 w-7 rounded-full ring-2 ring-white/20"
                        onError={() => setHasAvatarLoadError(true)}
                      />
                    ) : (
                      <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center">
                        <User className="w-3.5 h-3.5 text-white/60" strokeWidth={1.75} />
                      </div>
                    )}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="rounded-2xl border-white/10 shadow-2xl"
                  style={{
                    background: 'rgba(28,28,30,0.96)',
                    backdropFilter: 'blur(40px)',
                    WebkitBackdropFilter: 'blur(40px)',
                  }}
                >
                  <DropdownMenuItem disabled className="text-white/60 text-sm">
                    <User className="w-4 h-4 mr-2" strokeWidth={1.75} />
                    {session.user?.name || session.user?.email || 'Signed-in account'}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleLogout} className="text-red-400">
                    <LogOut className="w-4 h-4 mr-2" strokeWidth={1.75} />
                    Logout
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button
                asChild
                size="sm"
                className="ml-1 rounded-full bg-[#007AFF] hover:bg-[#0062cc] text-white"
              >
                <Link href="/login">Login</Link>
              </Button>
            )}
          </nav>
        </div>
      </header>
    </>
  );
}
