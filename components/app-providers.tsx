'use client';

import { SessionProvider } from 'next-auth/react';
import { useMongoSync } from '@/lib/hooks/useMongoSync';

function InnerProviders({ children }: { children: React.ReactNode }) {
  useMongoSync();

  return <>{children}</>;
}

export default function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <InnerProviders>{children}</InnerProviders>
    </SessionProvider>
  );
}
