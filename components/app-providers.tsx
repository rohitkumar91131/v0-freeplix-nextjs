'use client';

import type { Session } from 'next-auth';
import { SessionProvider } from 'next-auth/react';
import { useMongoSync } from '@/lib/hooks/useMongoSync';

function InnerProviders({ children }: { children: React.ReactNode }) {
  useMongoSync();

  return <>{children}</>;
}

export default function AppProviders({
  children,
  session,
}: {
  children: React.ReactNode;
  session?: Session | null;
}) {
  return (
    <SessionProvider session={session}>
      <InnerProviders>{children}</InnerProviders>
    </SessionProvider>
  );
}
