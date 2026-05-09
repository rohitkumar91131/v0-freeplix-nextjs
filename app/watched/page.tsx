'use client';

import Header from '@/components/header';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { CheckCircle } from 'lucide-react';
import WatchedSection from '@/components/watched-section';

export default function WatchedPage() {

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <div className="flex items-center gap-3 mb-8">
          <CheckCircle className="w-8 h-8 text-green-500" />
          <div>
            <h1 className="text-3xl font-bold">Already Watched</h1>
            <p className="text-sm text-gray-400 mt-1">
              Movies and shows you&apos;ve already seen. We use these to generate personalized recommendations.
            </p>
          </div>
        </div>

        <WatchedSection />

        <div className="mt-8">
          <Button asChild variant="outline">
            <Link href="/">Browse More Content</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
