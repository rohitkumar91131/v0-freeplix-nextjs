'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { signIn, useSession } from 'next-auth/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';

export default function SetupPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const { apiKey } = useAppStore();
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  // If TMDB key is available (from env or stored), redirect to home
  useEffect(() => {
    if (!hydrated) return;
    const envKey = process.env.NEXT_PUBLIC_TMDB_API_KEY;
    if (envKey || apiKey) {
      router.push('/');
    }
  }, [hydrated, apiKey, router]);

  if (!hydrated) {
    return <div className="min-h-screen bg-background"></div>;
  }

  // If env key is set, the user will be redirected — show nothing
  if (process.env.NEXT_PUBLIC_TMDB_API_KEY || apiKey) {
    return null;
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Welcome to FreePlix</CardTitle>
          <CardDescription>Sign in to sync your watch history and preferences across devices</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            <Alert>
              <AlertDescription>
                FreePlix is ready to use. Sign in with Google to save your favorites and watch history to the cloud.
              </AlertDescription>
            </Alert>

            {session ? (
              <Alert>
                <AlertDescription>
                  Signed in as <span className="font-semibold">{session.user?.name || session.user?.email}</span>
                </AlertDescription>
              </Alert>
            ) : (
              <Button onClick={() => signIn('google')} variant="outline" className="w-full">
                Continue with Google
              </Button>
            )}

            <Button onClick={() => router.push('/')} className="w-full">
              {session ? 'Go to Home' : 'Continue without signing in'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
