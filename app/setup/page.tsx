'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { initializeTMDBClient, getTMDBClient } from '@/lib/tmdb';
import { signIn, useSession } from 'next-auth/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';

export default function SetupPage() {
  const { data: session } = useSession();
  const [apiKey, setApiKey] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const router = useRouter();
  const { setApiKey: storeApiKey, apiKey: storedApiKey } = useAppStore();

  useEffect(() => {
    setHydrated(true);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    if (!apiKey.trim()) {
      setError('Please enter a valid API key');
      setLoading(false);
      return;
    }

    try {
      // Initialize TMDB client with the API key
      initializeTMDBClient(apiKey);
      
      // Test the API key by making a simple request
      const client = getTMDBClient();
      if (!client) {
        throw new Error('Failed to initialize TMDB client');
      }

      // Validate the API key works
      await client.getTrendingMovies(1);
      
      // Store the API key in the app store
      storeApiKey(apiKey);
      
      // Redirect to home page
      router.push('/');
    } catch (err: any) {
      console.error('[v0] Setup Error:', err.message);
      const errorMessage = err.response?.data?.status_message || 
        'Failed to validate API key. Please check your TMDB API key and try again.';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  if (!hydrated) {
    return <div className="min-h-screen bg-background"></div>;
  }

  if (storedApiKey) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>API Key Already Set</CardTitle>
            <CardDescription>You can proceed to the home page</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => router.push('/')} className="w-full">
              Go to Home
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>FreePlix Setup</CardTitle>
          <CardDescription>Enter your TMDB API key to get started</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                Optional: sign in to sync your watch history and likes.
              </p>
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
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 border-t border-muted pt-4">
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <div className="space-y-2">
                <label htmlFor="apikey" className="block text-sm font-medium">
                  TMDB API Key
                </label>
                <Input
                  id="apikey"
                  type="password"
                  placeholder="Enter your TMDB API v3 key"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  disabled={loading}
                />
                <p className="text-xs text-muted-foreground">
                  Get your free API key at{' '}
                  <a
                    href="https://www.themoviedb.org/settings/api"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-foreground"
                  >
                    themoviedb.org
                  </a>
                </p>
              </div>
              <Button type="submit" disabled={loading} className="w-full">
                {loading ? 'Setting up...' : 'Continue'}
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
