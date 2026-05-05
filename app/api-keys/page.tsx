'use client';

import { useState, useEffect } from 'react';
import { useAppStore } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import Header from '@/components/header';
import { Eye, EyeOff, Copy, Trash2, Plus } from 'lucide-react';
import Link from 'next/link';

interface ApiKey {
  id: string;
  name: string;
  key: string;
  type: 'tmdb' | 'groq';
  createdAt: number;
  lastUsed?: number;
}

export default function ApiKeysPage() {
  const { apiKey: tmdbKey, setApiKey } = useAppStore();
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [showKey, setShowKey] = useState<Record<string, boolean>>({});
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyValue, setNewKeyValue] = useState('');
  const [newKeyType, setNewKeyType] = useState<'tmdb' | 'groq'>('tmdb');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
    // Load API keys from localStorage
    const stored = localStorage.getItem('api_keys_managed');
    if (stored) {
      try {
        setApiKeys(JSON.parse(stored));
      } catch {
        setApiKeys([]);
      }
    }
  }, []);

  const handleAddKey = () => {
    if (!newKeyName.trim() || !newKeyValue.trim()) return;

    const newKey: ApiKey = {
      id: `${newKeyType}_${Date.now()}`,
      name: newKeyName,
      key: newKeyValue,
      type: newKeyType,
      createdAt: Date.now(),
    };

    const updated = [...apiKeys, newKey];
    setApiKeys(updated);
    localStorage.setItem('api_keys_managed', JSON.stringify(updated));

    // If it's a TMDB key, update the app store
    if (newKeyType === 'tmdb') {
      setApiKey(newKeyValue);
    }

    setNewKeyName('');
    setNewKeyValue('');
  };

  const handleDeleteKey = (id: string) => {
    const updated = apiKeys.filter((k) => k.id !== id);
    setApiKeys(updated);
    localStorage.setItem('api_keys_managed', JSON.stringify(updated));
  };

  const handleCopyKey = (key: string) => {
    navigator.clipboard.writeText(key);
  };

  const toggleShowKey = (id: string) => {
    setShowKey((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const maskKey = (key: string) => {
    if (key.length <= 8) return '*'.repeat(key.length);
    return key.substring(0, 4) + '*'.repeat(key.length - 8) + key.substring(key.length - 4);
  };

  if (!hydrated) {
    return <div className="min-h-screen bg-background"></div>;
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto">
          {/* Page Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold mb-2">API Key Management</h1>
            <p className="text-gray-400">Manage your TMDB and Groq API keys securely</p>
          </div>

          {/* Current TMDB Key Status */}
          {process.env.NEXT_PUBLIC_TMDB_API_KEY ? (
            <Card className="mb-8 p-6 border-l-4 border-l-green-500">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-green-600 mb-1">✓ TMDB API Key Configured</h3>
                  <p className="text-sm text-gray-400">TMDB API key is set via server environment variable. No manual setup needed.</p>
                </div>
                <div className="text-2xl font-bold text-green-600">✓</div>
              </div>
            </Card>
          ) : tmdbKey && (
            <Card className="mb-8 p-6 border-l-4 border-l-green-500">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-green-600 mb-1">✓ TMDB API Key Active</h3>
                  <p className="text-sm text-gray-400">Your TMDB API key is configured and ready to use</p>
                </div>
                <div className="text-2xl font-bold text-green-600">✓</div>
              </div>
            </Card>
          )}

          {/* Add New Key Form */}
          <Card className="mb-8 p-6">
            <h2 className="text-xl font-semibold mb-4">Add New API Key</h2>
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Input
                  placeholder="Key name (e.g., 'TMDB Production')"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                />
                <select
                  value={newKeyType}
                  onChange={(e) => setNewKeyType(e.target.value as 'tmdb' | 'groq')}
                  className="rounded-md border border-gray-300 bg-background px-3 py-2"
                >
                  <option value="tmdb">TMDB API</option>
                  <option value="groq">Groq API</option>
                </select>
                <Button
                  onClick={handleAddKey}
                  disabled={!newKeyName.trim() || !newKeyValue.trim()}
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Key
                </Button>
              </div>
              <Input
                placeholder="Paste your API key here"
                type="password"
                value={newKeyValue}
                onChange={(e) => setNewKeyValue(e.target.value)}
              />
              <p className="text-xs text-gray-500">Keys are stored locally in your browser and never sent to our servers</p>
            </div>
          </Card>

          {/* API Keys List */}
          <div>
            <h2 className="text-xl font-semibold mb-4">Your API Keys</h2>
            {apiKeys.length === 0 ? (
              <Card className="p-8 text-center">
                <p className="text-gray-400 mb-4">No API keys added yet</p>
                <p className="text-sm text-gray-500">Add your first API key above to get started</p>
              </Card>
            ) : (
              <div className="space-y-3">
                {apiKeys.map((apiKeyItem) => (
                  <Card key={apiKeyItem.id} className="p-4 flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <span className="inline-block px-2 py-1 text-xs font-semibold rounded bg-blue-900 text-blue-200">
                          {apiKeyItem.type.toUpperCase()}
                        </span>
                        <h3 className="font-semibold">{apiKeyItem.name}</h3>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-gray-400">
                        <code className="bg-gray-900 px-2 py-1 rounded font-mono">
                          {showKey[apiKeyItem.id] ? apiKeyItem.key : maskKey(apiKeyItem.key)}
                        </code>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleShowKey(apiKeyItem.id)}
                        className="text-gray-400 hover:text-white"
                      >
                        {showKey[apiKeyItem.id] ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCopyKey(apiKeyItem.key)}
                        className="text-gray-400 hover:text-white"
                      >
                        <Copy className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteKey(apiKeyItem.id)}
                        className="text-red-500 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* Help Section */}
          <Card className="mt-8 p-6 bg-blue-900/20 border-blue-800">
            <h3 className="font-semibold mb-3">Need Help?</h3>
            <ul className="space-y-2 text-sm text-gray-300">
              <li>
                • Get your TMDB API key from{' '}
                <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">
                  TMDB Settings
                </a>
              </li>
              <li>
                • Get your Groq API key from{' '}
                <a href="https://console.groq.com/keys" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">
                  Groq Console
                </a>
              </li>
            </ul>
          </Card>

          {/* Back Button */}
          <div className="mt-8">
            <Link href="/">
              <Button variant="outline">Back to Home</Button>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
