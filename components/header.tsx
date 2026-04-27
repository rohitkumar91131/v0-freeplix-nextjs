'use client';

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
import { Heart, History, Settings, LogOut, Key, Shield } from 'lucide-react';

export default function Header() {
  const router = useRouter();
  const { setApiKey } = useAppStore();

  const handleLogout = () => {
    setApiKey('');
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
              <Button variant="ghost" size="sm">
                <Settings className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => router.push('/api-keys')}>
                <Key className="w-4 h-4 mr-2" />
                API Keys
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push('/settings')}>
                <Settings className="w-4 h-4 mr-2" />
                Settings
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleLogout} className="text-red-600">
                <LogOut className="w-4 h-4 mr-2" />
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>
      </div>
    </header>
  );
}
