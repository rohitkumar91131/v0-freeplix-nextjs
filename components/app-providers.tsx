'use client';

import { SessionProvider } from 'next-auth/react';
import { useMongoSync } from '@/lib/hooks/useMongoSync';
import { MainPageStateProvider } from '@/lib/hooks/useMainPageState';

function InnerProviders({ children }: { children: React.ReactNode }) {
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
