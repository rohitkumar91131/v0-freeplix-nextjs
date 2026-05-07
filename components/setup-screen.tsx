'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Sparkles } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { initializeTMDBClient } from '@/lib/tmdb';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

type SetupScreenProps = {
  title?: string;
  description?: string;
  returnTo?: string;
};

export default function SetupScreen({
  title = 'Set up FreePlix',
  description = 'Enter your TMDB API key to continue browsing movies and shows.',
  returnTo = '/',
}: SetupScreenProps) {
  const router = useRouter();
  const envKey = process.env.NEXT_PUBLIC_TMDB_API_KEY;
  const { apiKey, setApiKey } = useAppStore();
  const [value, setValue] = useState(apiKey);
  const [error, setError] = useState('');

  useEffect(() => {
    if (envKey) {
      router.replace(returnTo);
    }
  }, [envKey, returnTo, router]);

  const handleSubmit = () => {
    const trimmedKey = value.trim();
    if (!trimmedKey) {
      setError('Please enter a valid TMDB API key.');
      return;
    }

    setApiKey(trimmedKey);
    initializeTMDBClient(trimmedKey);
    router.replace(returnTo);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="container mx-auto flex min-h-screen max-w-2xl items-center px-4 py-10">
        <Card className="w-full border-white/10 bg-card/80 shadow-2xl backdrop-blur">
          <CardHeader className="space-y-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <KeyRound className="h-6 w-6" />
            </div>
            <div className="space-y-2">
              <CardTitle className="flex items-center gap-2 text-2xl">
                {title}
                <Sparkles className="h-5 w-5 text-yellow-400" />
              </CardTitle>
              <CardDescription>{description}</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="tmdb-api-key" className="text-sm font-medium">
                TMDB API Key
              </label>
              <Input
                id="tmdb-api-key"
                type="password"
                value={value}
                placeholder="Paste your TMDB API key"
                onChange={(event) => {
                  setValue(event.target.value);
                  if (error) setError('');
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    handleSubmit();
                  }
                }}
              />
            </div>

            {error && <p className="text-sm text-red-400">{error}</p>}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button onClick={handleSubmit} className="sm:min-w-40">
                Save and continue
              </Button>
              <a
                href="https://www.themoviedb.org/settings/api"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                Get a free TMDB API key
              </a>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
