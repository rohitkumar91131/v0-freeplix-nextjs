'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { signIn, signOut, useSession } from 'next-auth/react';
import Header from '@/components/header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Switch } from '@/components/ui/switch';
import { Trash2, Key, LogIn, LogOut, Sparkles } from 'lucide-react';
import SetupScreen from '@/components/setup-screen';

export default function SettingsPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const {
    apiKey,
    setApiKey,
    favorites,
    watchHistory,
    alreadyWatched,
    clearWatchHistory,
    feedSettings,
    updateFeedSettings,
    resetUserData,
  } = useAppStore();
  const [showApiKey, setShowApiKey] = useState(false);
  const [newApiKey, setNewApiKey] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_TMDB_API_KEY && !apiKey) {
      router.replace('/setup');
    }
  }, [apiKey, router]);

  if (!process.env.NEXT_PUBLIC_TMDB_API_KEY && !apiKey) {
    return (
      <SetupScreen
        title="Set up FreePlix settings"
        description="Add your TMDB API key before opening settings."
      />
    );
  }

  const handleApiKeyUpdate = () => {
    if (!newApiKey.trim()) {
      setMessage('Please enter a valid API key');
      return;
    }
    setApiKey(newApiKey);
    setNewApiKey('');
    setShowApiKey(false);
    setMessage('API key updated successfully!');
    setTimeout(() => setMessage(''), 3000);
  };

  const handleClearHistory = () => {
    if (window.confirm('Are you sure you want to clear your watch history?')) {
      clearWatchHistory();
      setMessage('Watch history cleared.');
      setTimeout(() => setMessage(''), 3000);
    }
  };

  const handleLogout = async () => {
    if (window.confirm('Are you sure you want to logout?')) {
      resetUserData();
      setApiKey('');
      if (session) {
        await signOut({ callbackUrl: '/setup' });
        return;
      }
      router.push('/setup');
    }
  };

  const maskApiKey = (key: string) => {
    if (key.length <= 8) return key;
    return key.substring(0, 4) + '*'.repeat(key.length - 8) + key.substring(key.length - 4);
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold mb-8">Settings</h1>

        {message && (
          <Alert className="mb-6">
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}

        <div className="max-w-2xl space-y-6">
          {/* API Key Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Key className="w-5 h-5" />
                API Configuration
              </CardTitle>
              <CardDescription>TMDB API key configuration</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {process.env.NEXT_PUBLIC_TMDB_API_KEY ? (
                <Alert>
                  <AlertDescription>
                    ✅ TMDB API key is configured from the server environment. No manual setup required.
                  </AlertDescription>
                </Alert>
              ) : (
                <>
                  <div>
                    <label className="block text-sm font-medium mb-2">Current API Key</label>
                    <div className="flex items-center gap-2">
                      <Input
                        type={showApiKey ? 'text' : 'password'}
                        value={showApiKey ? apiKey : maskApiKey(apiKey)}
                        readOnly
                        className="bg-muted"
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowApiKey(!showApiKey)}
                      >
                        {showApiKey ? 'Hide' : 'Show'}
                      </Button>
                    </div>
                  </div>

                  {!showApiKey && (
                    <div>
                      <label className="block text-sm font-medium mb-2">Update API Key</label>
                      <div className="flex gap-2">
                        <Input
                          type="password"
                          placeholder="Enter new TMDB API key"
                          value={newApiKey}
                          onChange={(e) => setNewApiKey(e.target.value)}
                        />
                        <Button onClick={handleApiKeyUpdate}>Update</Button>
                      </div>
                      <p className="text-xs text-muted-foreground mt-2">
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
                  )}
                </>
              )}
            </CardContent>
          </Card>

          {/* Statistics */}
          <Card>
            <CardHeader>
              <CardTitle>Your Statistics</CardTitle>
              <CardDescription>Overview of your activity</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Favorites</p>
                  <p className="text-2xl font-bold">{favorites.length}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Watch History</p>
                  <p className="text-2xl font-bold">{watchHistory.length}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Already Watched</p>
                  <p className="text-2xl font-bold">{alreadyWatched.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Recommendation Feed */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="w-5 h-5" />
                Recommendation Feed
              </CardTitle>
              <CardDescription>Control what powers your personalized feed</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Personalized recommendations</p>
                  <p className="text-xs text-muted-foreground">Based on your watch history and likes</p>
                </div>
                <Switch
                  checked={feedSettings.includePersonalized}
                  onCheckedChange={(checked) => updateFeedSettings({ includePersonalized: checked })}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Include watch history</p>
                  <p className="text-xs text-muted-foreground">
                    Include recently watched items for recommendations
                  </p>
                </div>
                <Switch
                  checked={feedSettings.includeWatchHistory}
                  onCheckedChange={(checked) => updateFeedSettings({ includeWatchHistory: checked })}
                  disabled={!feedSettings.includePersonalized}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Include favorites</p>
                  <p className="text-xs text-muted-foreground">Include items you've favorited</p>
                </div>
                <Switch
                  checked={feedSettings.includeFavorites}
                  onCheckedChange={(checked) => updateFeedSettings({ includeFavorites: checked })}
                  disabled={!feedSettings.includePersonalized}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">AI recommendations</p>
                  <p className="text-xs text-muted-foreground">Generate AI picks when available</p>
                </div>
                <Switch
                  checked={feedSettings.includeAi}
                  onCheckedChange={(checked) => updateFeedSettings({ includeAi: checked })}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Trending fallback</p>
                  <p className="text-xs text-muted-foreground">
                    Show trending content when no personalized data is available
                  </p>
                </div>
                <Switch
                  checked={feedSettings.includeTrending}
                  onCheckedChange={(checked) => updateFeedSettings({ includeTrending: checked })}
                />
              </div>
            </CardContent>
          </Card>

          {/* Storage Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trash2 className="w-5 h-5" />
                Storage Management
              </CardTitle>
              <CardDescription>Manage your stored data</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <p className="text-sm font-medium">Clear Watch History</p>
                <p className="text-sm text-muted-foreground mb-3">
                  This will remove all items from your watch history
                </p>
                <Button
                  variant="outline"
                  onClick={handleClearHistory}
                  disabled={watchHistory.length === 0}
                >
                  Clear History
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Account Section */}
          <Card className="border-red-200">
            <CardHeader>
              <CardTitle className="text-red-600">Account</CardTitle>
              <CardDescription>Sign in to sync your profile</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {session ? (
                <>
                  <div className="text-sm text-muted-foreground">
                    Signed in as <span className="font-semibold">{session.user?.name || session.user?.email}</span>
                  </div>
                  <Button variant="destructive" onClick={handleLogout} className="w-full">
                    <LogOut className="w-4 h-4 mr-2" />
                    Logout
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    You&apos;ll be returned to the setup page and will need to enter your API key again
                  </p>
                </>
              ) : (
                <Button onClick={() => signIn('google')} className="w-full">
                  <LogIn className="w-4 h-4 mr-2" />
                  Sign in / Sign up with Google
                </Button>
              )}
            </CardContent>
          </Card>

          {/* About Section */}
          <Card>
            <CardHeader>
              <CardTitle>About FreePlix</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              <p>
                FreePlix is a modern streaming app powered by The Movie Database (TMDB) API.
              </p>
              <p>
                Browse thousands of movies and TV shows, create your favorites list, and keep track of what you&apos;ve watched.
              </p>
              <p className="pt-2">
                <a
                  href="https://www.themoviedb.org/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-foreground"
                >
                  Visit TMDB
                </a>
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
