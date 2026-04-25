'use client';

import { useEffect, useState } from 'react';
import { useAppStore } from '@/lib/store';
import { getCachedRecommendations, setCachedRecommendations } from '@/lib/cookies';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Lightbulb } from 'lucide-react';

interface Recommendation {
  id: number;
  title: string;
  type: 'movie' | 'tv';
  reason: string;
}

export function GroqRecommendations() {
  const { watchHistory, favorites } = useAppStore();
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    // Check if we have cached recommendations
    const cached = getCachedRecommendations();
    if (cached && cached.length > 0) {
      setRecommendations(cached);
      return;
    }

    // Only generate recommendations if user has watch history or favorites
    if (watchHistory.length === 0 && favorites.length === 0) {
      return;
    }

    const generateRecommendations = async () => {
      try {
        setLoading(true);
        setError('');

        const response = await fetch('/api/recommendations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            watchHistory,
            favorites,
          }),
        });

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || 'Failed to get recommendations');
        }

        const data = await response.json();
        if (data.recommendations && data.recommendations.length > 0) {
          setRecommendations(data.recommendations);
          setCachedRecommendations(data.recommendations);
        }
      } catch (err: any) {
        console.error('[v0] Recommendations error:', err.message);
        setError('Could not generate recommendations');
      } finally {
        setLoading(false);
      }
    };

    generateRecommendations();
  }, [watchHistory, favorites]);

  if (recommendations.length === 0 && !loading) {
    return null;
  }

  return (
    <Card className="bg-gradient-to-br from-blue-900/20 to-purple-900/20 border-blue-800/50">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Lightbulb className="w-5 h-5 text-blue-400" />
          AI Recommendations
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading && (
          <div className="text-center py-8">
            <p className="text-gray-400">Generating personalized recommendations...</p>
          </div>
        )}

        {error && (
          <div className="text-center py-4">
            <p className="text-amber-400 text-sm">{error}</p>
          </div>
        )}

        {recommendations.length > 0 && (
          <div className="space-y-3">
            {recommendations.slice(0, 5).map((rec) => (
              <Link key={`${rec.type}-${rec.id}`} href={`/detail/${rec.type}/${rec.id}`}>
                <Button
                  variant="ghost"
                  className="w-full justify-start text-left h-auto py-3 hover:bg-white/10"
                >
                  <div className="flex-1">
                    <p className="font-semibold text-sm">{rec.title}</p>
                    <p className="text-xs text-gray-400 mt-1">{rec.reason}</p>
                  </div>
                  <span className="text-xs bg-blue-900/50 px-2 py-1 rounded ml-2">
                    {rec.type === 'movie' ? 'Movie' : 'TV'}
                  </span>
                </Button>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
