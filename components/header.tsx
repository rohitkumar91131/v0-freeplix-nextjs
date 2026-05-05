'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { signIn, signOut, useSession } from 'next-auth/react';
import { Heart, History, Settings, LogOut, Key, Shield, LogIn, User } from 'lucide-react';

export default function Header() {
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
    <header className="border-b bg-card">
      <div className="container mx-auto px-4 py-4 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2">
          <img 
            src="https://res.cloudinary.com/dkaxd3wha/image/upload/v1777030040/1_wyfico.png" 
            alt="FreePlix Logo" 
            className="h-10 w-10 rounded-full"
          />
        </Link>
        <nav className="flex items-center gap-4">
          <Link href="/favorites">
            <Button variant="ghost" size="sm" className="gap-2">
              <Heart className="w-4 h-4" />
              <span className="hidden sm:inline">Favorites</span>
            </Button>
          </Link>
          <Link href="/history">
            <Button variant="ghost" size="sm" className="gap-2">
              <History className="w-4 h-4" />
              <span className="hidden sm:inline">History</span>
            </Button>
          </Link>
          <Link href="/disclaimer">
            <Button variant="ghost" size="sm" className="gap-2">
              <Shield className="w-4 h-4" />
              <span className="hidden sm:inline">Disclaimer</span>
            </Button>
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="gap-2">
                {session?.user?.image && !hasAvatarLoadError ? (
                  <Image
                    src={session.user.image}
                    alt={session.user.name || session.user.email || 'User avatar'}
                    width={24}
                    height={24}
                    className="h-6 w-6 rounded-full"
                    onError={() => setHasAvatarLoadError(true)}
                  />
                ) : (
                  <Settings className="w-4 h-4" />
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {session && (
                <DropdownMenuItem disabled>
                  <User className="w-4 h-4 mr-2" />
                  {session.user?.name || session.user?.email || 'Signed-in account'}
                </DropdownMenuItem>
              )}
              {!session && (
                <DropdownMenuItem onClick={() => signIn('google')}>
                  <LogIn className="w-4 h-4 mr-2" />
                  Sign in / Sign up with Google
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => router.push('/api-keys')}>
                <Key className="w-4 h-4 mr-2" />
                API Keys
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push('/settings')}>
                <Settings className="w-4 h-4 mr-2" />
                Settings
              </DropdownMenuItem>
              {session && (
                <DropdownMenuItem onClick={handleLogout} className="text-red-600">
                  <LogOut className="w-4 h-4 mr-2" />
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
