'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { initializeTMDBClient } from '@/lib/tmdb';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';

export default function SetupPage() {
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
      initializeTMDBClient(apiKey);
      storeApiKey(apiKey);
      router.push('/');
    } catch (err) {
      setError('Failed to initialize with this API key. Please check and try again.');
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
          <form onSubmit={handleSubmit} className="space-y-4">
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
        </CardContent>
      </Card>
    </div>
  );
}
