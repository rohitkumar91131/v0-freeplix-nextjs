'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft } from '@/components/icons';
import { Button } from '@/components/ui/button';
import type { PlayerEmbedResolution } from '@/lib/player-provider';

interface EmbedPlayerFrameProps {
  title: string;
  backHref: string;
  resolution: PlayerEmbedResolution;
}

export default function EmbedPlayerFrame({
  title,
  backHref,
  resolution,
}: EmbedPlayerFrameProps) {
  const [iframeFailed, setIframeFailed] = useState(false);

  if (resolution.status !== 'ready' || iframeFailed) {
    const fallbackMessage =
      resolution.status === 'unavailable'
        ? resolution.message
        : 'Unable to load the embedded player. The provider may be unavailable or blocking cross-origin embedding for this title.';

    return (
      <div className="freeflix-embed-player rounded-2xl border border-white/10 shadow-2xl flex items-center justify-center p-6 sm:p-10">
        <div className="max-w-md text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/25 text-amber-400 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-white text-base sm:text-lg font-semibold">
              Playback Unavailable
            </h3>
            <p className="text-white/65 text-xs sm:text-sm leading-relaxed">
              {fallbackMessage}
            </p>
          </div>
          <div className="pt-1 flex items-center justify-center gap-3">
            <Button asChild variant="outline" size="sm" className="gap-2 rounded-xl border-white/15 bg-white/5 text-white hover:bg-white/10">
              <Link href={backHref}>
                <ArrowLeft className="w-4 h-4" />
                Back to Details
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="freeflix-embed-player rounded-2xl border border-white/10 shadow-2xl">
      <iframe
        src={resolution.embedUrl}
        title={`${title} player`}
        allow="fullscreen; autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        onError={() => setIframeFailed(true)}
      />
    </div>
  );
}
