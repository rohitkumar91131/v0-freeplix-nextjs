'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { signIn, signOut, useSession } from 'next-auth/react';
import { Heart, History, Settings, LogOut, Key, Shield, LogIn, User, CheckCircle } from 'lucide-react';
import AppleSearchBar from '@/components/apple-search-bar';

interface HeaderProps {
  onSearch?: (query: string) => void;
}

export default function Header({ onSearch }: HeaderProps) {
  const router = useRouter();
  const { data: session } = useSession();
  const { setApiKey, resetUserData } = useAppStore();
  const [hasAvatarLoadError, setHasAvatarLoadError] = useState(false);

  const handleLogout = async () => {
    resetUserData();
    setApiKey('');
    if (session) {
      await signOut({ callbackUrl: '/setup' });
      return;
    }
    router.push('/setup');
  };

  return (
    <header
      className="sticky top-0 z-50 border-b border-white/8"
      style={{
        background: 'rgba(13,13,13,0.75)',
        backdropFilter: 'saturate(180%) blur(20px)',
        WebkitBackdropFilter: 'saturate(180%) blur(20px)',
      }}
    >
      <div className="container mx-auto px-4 py-3 flex items-center gap-3">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 flex-none">
          <img
            src="https://res.cloudinary.com/dkaxd3wha/image/upload/v1777030040/1_wyfico.png"
            alt="FreePlix Logo"
            className="h-9 w-9 rounded-xl"
          />
        </Link>

        {/* ── Apple Search Bar (expands into the available space) ── */}
        <AppleSearchBar onSearchSubmit={onSearch} />

        {/* ── Nav items ────────────────────────────────────────── */}
        <nav className="flex items-center gap-1 flex-none ml-auto">
          <Link
            href="/favorites"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-white/60 hover:text-white hover:bg-white/8 transition-all duration-200 text-sm font-medium"
          >
            <Heart className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">Favorites</span>
          </Link>
          <Link
            href="/history"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-white/60 hover:text-white hover:bg-white/8 transition-all duration-200 text-sm font-medium"
          >
            <History className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">History</span>
          </Link>
          <Link
            href="/?tab=watched"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-white/60 hover:text-white hover:bg-white/8 transition-all duration-200 text-sm font-medium"
          >
            <CheckCircle className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">Watched</span>
          </Link>
          <Link
            href="/disclaimer"
            className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-white/60 hover:text-white hover:bg-white/8 transition-all duration-200 text-sm font-medium"
          >
            <Shield className="w-4 h-4" strokeWidth={1.75} />
            <span>Disclaimer</span>
          </Link>

          {/* User dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center justify-center w-8 h-8 rounded-full hover:bg-white/10 transition-all duration-200 ml-1">
                {session?.user?.image && !hasAvatarLoadError ? (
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
                    <Settings className="w-3.5 h-3.5 text-white/60" strokeWidth={1.75} />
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
              {session && (
                <DropdownMenuItem disabled className="text-white/60 text-sm">
                  <User className="w-4 h-4 mr-2" strokeWidth={1.75} />
                  {session.user?.name || session.user?.email || 'Signed-in account'}
                </DropdownMenuItem>
              )}
              {!session && (
                <DropdownMenuItem
                  onClick={() => signIn('google')}
                  className="text-white hover:text-[#007AFF] focus:text-[#007AFF]"
                >
                  <LogIn className="w-4 h-4 mr-2" strokeWidth={1.75} />
                  Sign in with Google
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={() => router.push('/api-keys')}
                className="text-white"
              >
                <Key className="w-4 h-4 mr-2" strokeWidth={1.75} />
                API Keys
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => router.push('/settings')}
                className="text-white"
              >
                <Settings className="w-4 h-4 mr-2" strokeWidth={1.75} />
                Settings
              </DropdownMenuItem>
              {session && (
                <DropdownMenuItem onClick={handleLogout} className="text-red-400">
                  <LogOut className="w-4 h-4 mr-2" strokeWidth={1.75} />
                  Logout
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>
      </div>
    </header>
  );
}
