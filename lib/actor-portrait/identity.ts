import { createHash } from 'crypto';
import {
  ACTOR_PORTRAIT_SOURCE_SIZE,
  type ActorPortraitDeliveryMode,
  type ActorPortraitSourceSize,
} from './types';

const TMDB_PROFILE_PATH_RE = /^\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i;
const PIPELINE_VERSION_RE = /^[a-zA-Z0-9._-]{1,24}$/;
const GITHUB_OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const GITHUB_REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;
const GITHUB_BRANCH_RE = /^[A-Za-z0-9._/-]{1,120}$/;
const COMMIT_SHA_RE = /^[a-f0-9]{40}$/i;
const SOURCE_HASH_RE = /^[a-f0-9]{32}$/;
const GITHUB_PORTRAIT_PATH_RE = /^actors\/[1-9]\d*\/[a-zA-Z0-9._-]{1,24}-[a-f0-9]{32}\.webp$/;

export function isValidPersonId(id: unknown): id is number {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0;
}

/**
 * Validates that a TMDB `profile_path` is a safe single-segment raster filename.
 * Rejects URLs, traversal, query strings, extra segments, and SVG/non-raster formats.
 */
export function isValidTMDBProfilePath(path: unknown): path is string {
  if (typeof path !== 'string') return false;
  if (path.length < 6 || path.length > 128) return false;
  if (
    path.includes('..') ||
    path.includes('?') ||
    path.includes('#') ||
    path.includes('\\') ||
    path.includes('%')
  ) {
    return false;
  }
  return TMDB_PROFILE_PATH_RE.test(path);
}

export function isValidPipelineVersion(version: unknown): version is string {
  return typeof version === 'string' && PIPELINE_VERSION_RE.test(version);
}

export function isValidGithubOwner(owner: unknown): owner is string {
  return typeof owner === 'string' && GITHUB_OWNER_RE.test(owner);
}

export function isValidGithubRepo(repo: unknown): repo is string {
  if (typeof repo !== 'string') return false;
  if (repo === '.' || repo === '..' || repo.includes('..')) return false;
  return GITHUB_REPO_RE.test(repo);
}

export function isValidGithubBranch(branch: unknown): branch is string {
  if (typeof branch !== 'string') return false;
  if (
    branch.startsWith('/') ||
    branch.endsWith('/') ||
    branch.includes('..') ||
    branch.includes('//')
  ) {
    return false;
  }
  return GITHUB_BRANCH_RE.test(branch);
}

export function isValidCommitSha(sha: unknown): sha is string {
  return typeof sha === 'string' && COMMIT_SHA_RE.test(sha);
}

export function isValidGithubPortraitPath(filePath: unknown): filePath is string {
  return typeof filePath === 'string' && GITHUB_PORTRAIT_PATH_RE.test(filePath);
}

/**
 * Computes a collision-resistant 32-hex-char (128-bit) SHA-256 source hash
 * from the canonical TMDB source identity (`profile_path` + selected size + optional content digest).
 */
export function computePortraitSourceHash(
  sourceImagePath: string,
  sourceSize: ActorPortraitSourceSize = ACTOR_PORTRAIT_SOURCE_SIZE,
  contentDigest?: string
): string {
  if (!isValidTMDBProfilePath(sourceImagePath)) {
    throw new Error('INVALID_SOURCE_IMAGE_PATH');
  }
  const canonical = contentDigest
    ? `tmdb:${sourceSize}:${sourceImagePath}:${contentDigest}`
    : `tmdb:${sourceSize}:${sourceImagePath}`;
  return createHash('sha256').update(canonical).digest('hex').slice(0, 32);
}

export function buildPortraitCacheId(
  personId: number,
  pipelineVersion: string,
  sourceHash: string
): string {
  if (!isValidPersonId(personId)) {
    throw new Error('INVALID_PERSON_ID');
  }
  if (!isValidPipelineVersion(pipelineVersion)) {
    throw new Error('INVALID_PIPELINE_VERSION');
  }
  if (!SOURCE_HASH_RE.test(sourceHash)) {
    throw new Error('INVALID_SOURCE_HASH');
  }
  return `${personId}:${pipelineVersion}:${sourceHash}`;
}

/**
 * Builds the deterministic, immutable repository path:
 * `actors/<personId>/<pipelineVersion>-<sourceHash>.webp`
 */
export function buildGithubPortraitPath(
  personId: number,
  pipelineVersion: string,
  sourceHash: string
): string {
  if (!isValidPersonId(personId)) {
    throw new Error('INVALID_PERSON_ID');
  }
  if (!isValidPipelineVersion(pipelineVersion)) {
    throw new Error('INVALID_PIPELINE_VERSION');
  }
  if (!SOURCE_HASH_RE.test(sourceHash)) {
    throw new Error('INVALID_SOURCE_HASH');
  }
  return `actors/${personId}/${pipelineVersion}-${sourceHash}.webp`;
}

export interface DeliveryUrlInput {
  owner: string;
  repo: string;
  commitSha: string;
  githubPath: string;
  delivery: ActorPortraitDeliveryMode;
}

/**
 * Builds the immutable commit-pinned delivery URL for a stored WebP portrait.
 * Defaults to `raw.githubusercontent.com`; optional `jsdelivr` mode uses `cdn.jsdelivr.net/gh`.
 */
export function buildPortraitDeliveryUrl(input: DeliveryUrlInput): string {
  const { owner, repo, commitSha, githubPath, delivery } = input;
  if (!isValidGithubOwner(owner) || !isValidGithubRepo(repo)) {
    throw new Error('INVALID_GITHUB_REPO_TARGET');
  }
  if (!isValidCommitSha(commitSha)) {
    throw new Error('INVALID_COMMIT_SHA');
  }
  if (!isValidGithubPortraitPath(githubPath)) {
    throw new Error('INVALID_GITHUB_PATH');
  }

  if (delivery === 'jsdelivr') {
    return `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${commitSha}/${githubPath}`;
  }
  return `https://raw.githubusercontent.com/${owner}/${repo}/${commitSha}/${githubPath}`;
}

/**
 * Sanitizes an error code for safe storage in MongoDB and structured logs.
 * Never includes tokens, headers, URLs, or arbitrary stack traces.
 */
export function sanitizePortraitErrorCode(raw: unknown): string {
  if (typeof raw !== 'string') return 'UNKNOWN_ERROR';
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 64);
  return cleaned || 'UNKNOWN_ERROR';
}
