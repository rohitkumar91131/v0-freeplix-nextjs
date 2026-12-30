import { getTMDBImageUrl } from '@/lib/tmdb-image';

export const DEFAULT_ACTOR_PORTRAIT_PIPELINE_VERSION = 'v1';
export const ACTOR_PORTRAIT_SOURCE_SIZE = 'w500' as const;

export type ActorPortraitSourceSize = typeof ACTOR_PORTRAIT_SOURCE_SIZE;
export type ActorPortraitStatus = 'processing' | 'ready' | 'failed';
export type ActorPortraitDeliveryMode = 'raw' | 'jsdelivr';
export type ActorPortraitModel = 'small' | 'medium';

/**
 * Serializable portrait state passed from the server-rendered person route
 * to `PersonClient`. Contains no credentials, tokens, or binary payloads.
 */
export interface ResolvedActorPortrait {
  /** 'cutout' when a validated transparent WebP asset is ready; 'original' otherwise. */
  mode: 'cutout' | 'original';
  /** Immutable commit-pinned transparent WebP URL, or original TMDB URL, or null. */
  imageUrl: string | null;
  /** Original TMDB portrait URL used as display-only fallback if cutout delivery fails. */
  fallbackUrl: string | null;
  /** Original TMDB profile_path preserved for conventional fallback rendering. */
  profilePath: string | null;
  /** Intrinsic image width when known (cutout metadata). */
  width: number | null;
  /** Intrinsic image height when known (cutout metadata). */
  height: number | null;
  /** Pipeline version that produced the cutout, or null for original fallback. */
  pipelineVersion: string | null;
}

/**
 * Persistent cache metadata document stored in MongoDB (`actor_portrait_cache`).
 * Stores metadata only — never image binaries, Base64, GridFS, or data URLs.
 */
export interface ActorPortraitCacheDocument {
  /** Deterministic unique cache key: `${personId}:${pipelineVersion}:${sourceHash}` */
  _id: string;
  personId: number;
  sourceImagePath: string;
  sourceSize: ActorPortraitSourceSize;
  sourceHash: string;
  pipelineVersion: string;
  status: ActorPortraitStatus;
  githubPath: string;
  commitSha?: string;
  blobSha?: string;
  imageUrl?: string;
  width?: number;
  height?: number;
  bytes?: number;
  leaseOwner?: string | null;
  leaseUntil?: Date | null;
  attempts: number;
  retryAfter?: Date | null;
  errorCode?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const ALLOWED_PORTRAIT_HOSTS = new Set([
  'raw.githubusercontent.com',
  'cdn.jsdelivr.net',
  'image.tmdb.org',
]);

/**
 * Validates that a portrait URL is an HTTPS URL on an approved image host
 * (never `data:`, `javascript:`, or arbitrary untrusted origins).
 */
export function isSafePortraitImageUrl(url: unknown): url is string {
  if (typeof url !== 'string' || url.length === 0 || url.length > 512) {
    return false;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    if (!ALLOWED_PORTRAIT_HOSTS.has(parsed.hostname.toLowerCase())) return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Builds the default safe original-portrait fallback descriptor.
 */
export function buildOriginalActorPortrait(
  profilePath: string | null | undefined
): ResolvedActorPortrait {
  const normalizedPath =
    typeof profilePath === 'string' && profilePath.trim().length > 0 ? profilePath.trim() : null;
  const originalUrl = normalizedPath
    ? getTMDBImageUrl(normalizedPath, ACTOR_PORTRAIT_SOURCE_SIZE)
    : null;

  return {
    mode: 'original',
    imageUrl: originalUrl,
    fallbackUrl: originalUrl,
    profilePath: normalizedPath,
    width: null,
    height: null,
    pipelineVersion: null,
  };
}
