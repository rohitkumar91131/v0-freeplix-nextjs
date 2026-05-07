'use client';

import { useEffect } from 'react';
import { SessionProvider } from 'next-auth/react';
import { useAppStore } from '@/lib/store';
import { initializeTMDBClient, getTMDBClient } from '@/lib/tmdb';
import { useMongoSync } from '@/lib/hooks/useMongoSync';
import { MainPageStateProvider } from '@/lib/hooks/useMainPageState';

function InnerProviders({ children }: { children: React.ReactNode }) {
  const { apiKey, setApiKey } = useAppStore();

  useEffect(() => {
    // Auto-initialize TMDB from env variable (takes precedence over stored key)
    const envKey = process.env.NEXT_PUBLIC_TMDB_API_KEY;
    if (envKey) {
      if (!apiKey) setApiKey(envKey);
      if (!getTMDBClient()) initializeTMDBClient(envKey);
    } else if (apiKey && !getTMDBClient()) {
      // Fall back to user-stored key if env key not available
      initializeTMDBClient(apiKey);
    }
  }, [apiKey, setApiKey]);

  // Sync store data with MongoDB when user is logged in
  useMongoSync();

  return <>{children}</>;
}

export default function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <MainPageStateProvider>
        <InnerProviders>{children}</InnerProviders>
      </MainPageStateProvider>
    </SessionProvider>
  );
}
