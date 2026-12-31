import 'server-only';
import { randomUUID } from 'node:crypto';
import {
  ACTOR_PORTRAIT_SOURCE_SIZE,
  buildOriginalActorPortrait,
  isSafeHeroGlowColor,
  isSafePortraitImageUrl,
  parsePortraitAlphaBounds,
  type ActorPortraitCacheDocument,
  type ResolvedActorPortrait,
} from './types';
import {
  buildGithubPortraitPath,
  buildPortraitCacheId,
  computePortraitSourceHash,
  isValidPersonId,
  isValidTMDBProfilePath,
  sanitizePortraitErrorCode,
} from './identity';
import {
  isActorPortraitConfigReady,
  loadActorPortraitConfig,
  type ActorPortraitConfig,
} from './config';
import { mongoActorPortraitStore, type ActorPortraitStore } from './cache';
import {
  PortraitProcessingError,
  processActorPortrait,
  type ProcessPortraitOptions,
  type ProcessedPortraitResult,
} from './process';
import {
  GithubPortraitError,
  createActorPortraitGithubClient,
  type ActorPortraitGithubClient,
} from './github';

const MAX_WARM_LRU_ENTRIES = 500;
const MIN_PROCESSING_BUDGET_MS = 400;
const WRITE_LOCK_TTL_MS = 8_000;

const COOLDOWN_TRANSIENT_MS = 5 * 60 * 1000; // 5 minutes
const COOLDOWN_AUTH_OR_RATE_LIMIT_MS = 15 * 60 * 1000; // 15 minutes
const COOLDOWN_VALIDATION_MS = 30 * 60 * 1000; // 30 minutes

const warmReadyCache = new Map<string, ResolvedActorPortrait>();
const inFlightResolutions = new Map<string, Promise<ResolvedActorPortrait>>();

export function clearWarmActorPortraitCache(): void {
  warmReadyCache.clear();
  inFlightResolutions.clear();
}

export function getWarmActorPortraitCacheSize(): number {
  return warmReadyCache.size;
}

function readWarmReadyCache(cacheId: string): ResolvedActorPortrait | null {
  const hit = warmReadyCache.get(cacheId);
  if (!hit) return null;
  // Refresh LRU order
  warmReadyCache.delete(cacheId);
  warmReadyCache.set(cacheId, hit);
  return hit;
}

function writeWarmReadyCache(cacheId: string, portrait: ResolvedActorPortrait): void {
  if (portrait.mode !== 'cutout' || !isSafePortraitImageUrl(portrait.imageUrl)) return;
  if (warmReadyCache.has(cacheId)) {
    warmReadyCache.delete(cacheId);
  } else if (warmReadyCache.size >= MAX_WARM_LRU_ENTRIES) {
    const oldest = warmReadyCache.keys().next().value;
    if (oldest) warmReadyCache.delete(oldest);
  }
  warmReadyCache.set(cacheId, portrait);
}

function docToReadyPortrait(
  doc: ActorPortraitCacheDocument | null | undefined,
  original: ResolvedActorPortrait
): ResolvedActorPortrait | null {
  if (!doc || doc.status !== 'ready') return null;
  if (!isSafePortraitImageUrl(doc.imageUrl)) return null;
  return {
    mode: 'cutout',
    imageUrl: doc.imageUrl,
    fallbackUrl: original.fallbackUrl,
    profilePath: original.profilePath,
    width: typeof doc.width === 'number' && doc.width > 0 ? doc.width : null,
    height: typeof doc.height === 'number' && doc.height > 0 ? doc.height : null,
    pipelineVersion: doc.pipelineVersion,
    alphaBounds: parsePortraitAlphaBounds(doc.alphaBounds),
    glowColor: isSafeHeroGlowColor(doc.glowColor) ? doc.glowColor : null,
  };
}

function classifyFailure(err: unknown): { errorCode: string; cooldownMs: number } {
  if (err instanceof GithubPortraitError) {
    const code = sanitizePortraitErrorCode(err.code);
    if (err.retryAfterMs && err.retryAfterMs > 0) {
      return { errorCode: code, cooldownMs: err.retryAfterMs };
    }
    if (
      code === 'GITHUB_AUTH_ERROR' ||
      code === 'GITHUB_FORBIDDEN' ||
      code === 'GITHUB_RATE_LIMITED'
    ) {
      return { errorCode: code, cooldownMs: COOLDOWN_AUTH_OR_RATE_LIMIT_MS };
    }
    return { errorCode: code, cooldownMs: COOLDOWN_TRANSIENT_MS };
  }

  if (err instanceof PortraitProcessingError) {
    const code = sanitizePortraitErrorCode(err.code);
    if (
      code.startsWith('ALPHA_VALIDATION_') ||
      code === 'INVALID_MIME' ||
      code === 'INVALID_RASTER_SIGNATURE' ||
      code === 'IMAGE_TOO_LARGE' ||
      code === 'IMAGE_TOO_SMALL' ||
      code === 'OUTPUT_TOO_LARGE'
    ) {
      return { errorCode: code, cooldownMs: COOLDOWN_VALIDATION_MS };
    }
    return { errorCode: code, cooldownMs: COOLDOWN_TRANSIENT_MS };
  }

  if (err instanceof Error) {
    const upper = sanitizePortraitErrorCode(err.message);
    if (upper === 'WRITE_LOCK_TIMEOUT' || upper === 'TIMEOUT') {
      return { errorCode: upper, cooldownMs: COOLDOWN_TRANSIENT_MS };
    }
    return { errorCode: 'PIPELINE_ERROR', cooldownMs: COOLDOWN_TRANSIENT_MS };
  }

  return { errorCode: 'PIPELINE_ERROR', cooldownMs: COOLDOWN_TRANSIENT_MS };
}

export interface PortraitLogEntry {
  personId: number;
  cacheId: string;
  outcome: string;
  durationMs: number;
  errorCode?: string;
  detail?: string;
}

export interface ResolveActorPortraitOptions {
  personId: number;
  profilePath: string | null | undefined;
  /** Optional dependency injection overrides for deterministic unit/integration tests. */
  config?: ActorPortraitConfig;
  store?: ActorPortraitStore;
  githubClient?: ActorPortraitGithubClient;
  processPortraitImpl?: (options: ProcessPortraitOptions) => Promise<ProcessedPortraitResult>;
  now?: () => Date;
  logger?: (entry: PortraitLogEntry) => void;
  disableLogging?: boolean;
}

function defaultLogger(entry: PortraitLogEntry): void {
  const payload = JSON.stringify(entry);
  if (entry.errorCode) {
    console.warn(`[ActorPortrait] ${payload}`);
  } else {
    console.info(`[ActorPortrait] ${payload}`);
  }
}

function sanitizeLogDetail(err: unknown, secretToken?: string): string | undefined {
  if (!(err instanceof Error) || !err.message) return undefined;
  let text = err.message.replace(/[\r\n\t]+/g, ' ').trim();
  if (secretToken && secretToken.length >= 4) {
    text = text.split(secretToken).join('[REDACTED]');
  }
  text = text
    .replace(/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]+\b/g, '[REDACTED]')
    .replace(/\bgithub_pat_[A-Za-z0-9_]+\b/g, '[REDACTED]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]');
  if (!text || text === sanitizePortraitErrorCode(text)) return undefined;
  return text.slice(0, 180);
}

function getConfigDiagnosticCode(config: ActorPortraitConfig): string {
  if (!config.enabled) return 'FEATURE_DISABLED';
  if (!config.githubToken) return 'MISSING_GITHUB_TOKEN';
  if (!config.githubOwner) return 'MISSING_GITHUB_OWNER';
  if (!config.githubRepo) return 'MISSING_GITHUB_REPO';
  return 'INVALID_CONFIG';
}

/**
 * Server-only SSR orchestrator for transparent actor portraits.
 *
 * - Never throws; always returns either a verified `'cutout'` portrait or the safe `'original'` fallback.
 * - On warm/Mongo cache hit: zero AI initialization, zero GitHub API calls, zero commits.
 * - On cache miss: acquires a fenced Mongo lease within global concurrency & window budgets,
 *   checks GitHub for deterministic orphan recovery, runs bounded cancellable processing,
 *   commits via Contents API under a short write lock, verifies reachability, and marks ready.
 * - Never logs tokens, headers, payloads, or private user data.
 */
export async function resolveActorPortrait(
  options: ResolveActorPortraitOptions
): Promise<ResolvedActorPortrait> {
  const startedAt = Date.now();
  const original = buildOriginalActorPortrait(options.profilePath);

  const emitLog = (cacheId: string, outcome: string, errorCode?: string, detail?: string) => {
    if (options.disableLogging) return;
    const fn = options.logger ?? defaultLogger;
    fn({
      personId: Number.isFinite(options.personId) ? options.personId : 0,
      cacheId,
      outcome,
      durationMs: Math.max(0, Date.now() - startedAt),
      ...(errorCode ? { errorCode: sanitizePortraitErrorCode(errorCode) } : {}),
      ...(detail ? { detail } : {}),
    });
  };

  if (!isValidPersonId(options.personId) || !isValidTMDBProfilePath(options.profilePath)) {
    return original;
  }

  const config = options.config ?? loadActorPortraitConfig();
  if (!isActorPortraitConfigReady(config)) {
    const code = getConfigDiagnosticCode(config);
    emitLog('', code === 'FEATURE_DISABLED' ? 'disabled' : 'config_incomplete', code === 'FEATURE_DISABLED' ? undefined : code);
    return original;
  }

  const store = options.store ?? mongoActorPortraitStore;
  if (!store.isConfigured()) {
    emitLog('', 'config_incomplete', 'MONGODB_URI_MISSING');
    return original;
  }

  const sourceHash = computePortraitSourceHash(options.profilePath, ACTOR_PORTRAIT_SOURCE_SIZE);
  const cacheId = buildPortraitCacheId(options.personId, config.pipelineVersion, sourceHash);
  const githubPath = buildGithubPortraitPath(options.personId, config.pipelineVersion, sourceHash);

  const log = (outcome: string, errorCode?: string, detail?: string) =>
    emitLog(cacheId, outcome, errorCode, detail);

  // 1. Fast warm in-memory positive cache (ready immutable URLs only)
  const warmHit = readWarmReadyCache(cacheId);
  if (warmHit) {
    log('warm_hit');
    return warmHit;
  }

  // 2. Deduplicate concurrent in-process requests for the exact same cache key
  const existingFlight = inFlightResolutions.get(cacheId);
  if (existingFlight) {
    return existingFlight;
  }

  const runPromise = (async (): Promise<ResolvedActorPortrait> => {
    const nowFn = options.now ?? (() => new Date());

    // 3. Read Mongo metadata cache (fail closed on DB outage)
    let cachedDoc: ActorPortraitCacheDocument | null = null;
    try {
      cachedDoc = await store.findById(cacheId);
    } catch {
      log('fallback', 'DB_UNAVAILABLE');
      return original;
    }

    const readyFromDb = docToReadyPortrait(cachedDoc, original);
    if (readyFromDb) {
      writeWarmReadyCache(cacheId, readyFromDb);
      log('db_hit');
      return readyFromDb;
    }

    const now = nowFn();
    if (
      cachedDoc?.status === 'processing' &&
      cachedDoc.leaseUntil instanceof Date &&
      cachedDoc.leaseUntil.getTime() > now.getTime()
    ) {
      log('fallback', 'LEASE_BUSY');
      return original;
    }
    if (
      cachedDoc?.status === 'failed' &&
      cachedDoc.retryAfter instanceof Date &&
      cachedDoc.retryAfter.getTime() > now.getTime()
    ) {
      log('fallback', 'COOLDOWN');
      return original;
    }

    // 4. Acquire fenced distributed lease + enforce global concurrency & window budgets
    const leaseOwner = randomUUID();
    const leaseDurationMs = Math.max(config.ssrBudgetMs + 15_000, 25_000);

    const lease = await store.tryAcquireLease({
      id: cacheId,
      personId: options.personId,
      sourceImagePath: options.profilePath!,
      sourceSize: ACTOR_PORTRAIT_SOURCE_SIZE,
      sourceHash,
      pipelineVersion: config.pipelineVersion,
      githubPath,
      leaseOwner,
      leaseDurationMs,
      maxConcurrentJobs: config.maxJobs,
      windowBudget: config.windowBudget,
      windowMs: config.windowMs,
      now,
    });

    if (!lease.acquired) {
      const racedReady = docToReadyPortrait(lease.existing, original);
      if (racedReady) {
        writeWarmReadyCache(cacheId, racedReady);
        log('db_hit');
        return racedReady;
      }
      log('fallback', lease.reason.toUpperCase());
      return original;
    }

    // 5. Execute bounded processing + commit under real AbortController cancellation
    const controller = new AbortController();
    const deadlineMs = Date.now() + config.ssrBudgetMs;
    const budgetTimer = setTimeout(() => {
      controller.abort();
    }, config.ssrBudgetMs);

    const githubClient = options.githubClient ?? createActorPortraitGithubClient(config);
    const processFn = options.processPortraitImpl ?? processActorPortrait;

    try {
      // 5a. Recover any orphaned deterministic commit in GitHub before re-running AI
      const existingRemote = await githubClient.checkExistingPortrait(
        githubPath,
        controller.signal
      );

      if (existingRemote) {
        const marked = await store.markReady(cacheId, leaseOwner, {
          commitSha: existingRemote.commitSha,
          blobSha: existingRemote.blobSha,
          imageUrl: existingRemote.imageUrl,
          width: existingRemote.width ?? 500,
          height: existingRemote.height ?? 750,
          bytes: existingRemote.bytes,
          now: nowFn(),
        });
        if (!marked) {
          log('fallback', 'LEASE_LOST');
          return original;
        }
        const recovered: ResolvedActorPortrait = {
          mode: 'cutout',
          imageUrl: existingRemote.imageUrl,
          fallbackUrl: original.fallbackUrl,
          profilePath: original.profilePath,
          width: existingRemote.width ?? 500,
          height: existingRemote.height ?? 750,
          pipelineVersion: config.pipelineVersion,
        };
        writeWarmReadyCache(cacheId, recovered);
        log('recovered_from_github');
        return recovered;
      }

      // 5b. Reserve remaining budget before running AI segmentation
      const remainingBeforeProcess = deadlineMs - Date.now();
      if (controller.signal.aborted || remainingBeforeProcess < MIN_PROCESSING_BUDGET_MS) {
        throw new PortraitProcessingError('BUDGET_EXCEEDED');
      }

      const processed = await processFn({
        profilePath: options.profilePath!,
        model: config.model,
        publicPath: config.modelPublicPath,
        signal: controller.signal,
      });

      if (controller.signal.aborted) {
        throw new PortraitProcessingError('TIMEOUT');
      }

      // 5c. Renew lease with fencing token before GitHub commit
      const renewed = await store.renewLease(
        cacheId,
        leaseOwner,
        new Date(nowFn().getTime() + leaseDurationMs),
        nowFn()
      );
      if (!renewed) {
        log('fallback', 'LEASE_LOST');
        return original;
      }

      const remainingBeforeCommit = Math.max(0, deadlineMs - Date.now());
      if (remainingBeforeCommit < 250) {
        throw new PortraitProcessingError('BUDGET_EXCEEDED');
      }

      // 5d. Serialize short GitHub branch write to avoid concurrent branch-head 409 conflicts
      const committed = await store.withWriteLock(
        `${config.githubOwner}/${config.githubRepo}@${config.githubBranch}`,
        leaseOwner,
        WRITE_LOCK_TTL_MS,
        Math.min(remainingBeforeCommit, 4_000),
        () =>
          githubClient.commitNewPortrait({
            githubPath,
            data: processed.buffer,
            personId: options.personId,
            signal: controller.signal,
          })
      );

      // 5e. Atomic fenced Mongo ready write (metadata only)
      const markedReady = await store.markReady(cacheId, leaseOwner, {
        commitSha: committed.commitSha,
        blobSha: committed.blobSha,
        imageUrl: committed.imageUrl,
        width: processed.width,
        height: processed.height,
        bytes: processed.bytes,
        alphaBounds: processed.alphaBounds ?? null,
        glowColor: processed.glowColor ?? null,
        now: nowFn(),
      });

      if (!markedReady) {
        log('fallback', 'LEASE_LOST');
        return original;
      }

      const readyPortrait: ResolvedActorPortrait = {
        mode: 'cutout',
        imageUrl: committed.imageUrl,
        fallbackUrl: original.fallbackUrl,
        profilePath: original.profilePath,
        width: processed.width,
        height: processed.height,
        pipelineVersion: config.pipelineVersion,
        alphaBounds: parsePortraitAlphaBounds(processed.alphaBounds),
        glowColor: isSafeHeroGlowColor(processed.glowColor) ? processed.glowColor : null,
      };
      writeWarmReadyCache(cacheId, readyPortrait);
      log(committed.reused ? 'reconciled' : 'generated');
      return readyPortrait;
    } catch (err) {
      const { errorCode, cooldownMs } = classifyFailure(err);
      const retryAfter = new Date(nowFn().getTime() + cooldownMs);
      try {
        await store.markFailed(cacheId, leaseOwner, errorCode, retryAfter, nowFn());
      } catch {
        // Swallow DB failure during failure bookkeeping; never crash SSR.
      }
      const detail =
        errorCode === 'GITHUB_AUTH_ERROR' || errorCode === 'GITHUB_FORBIDDEN'
          ? undefined
          : sanitizeLogDetail(err, config.githubToken);
      log('fallback', errorCode, detail);
      return original;
    } finally {
      clearTimeout(budgetTimer);
    }
  })();

  inFlightResolutions.set(cacheId, runPromise);
  try {
    return await runPromise;
  } finally {
    if (inFlightResolutions.get(cacheId) === runPromise) {
      inFlightResolutions.delete(cacheId);
    }
  }
}
