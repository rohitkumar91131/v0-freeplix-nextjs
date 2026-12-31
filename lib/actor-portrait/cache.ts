import 'server-only';
import { getDb } from '@/lib/mongodb';
import {
  isSafeHeroGlowColor,
  isSafePortraitImageUrl,
  parsePortraitAlphaBounds,
  type ActorPortraitCacheDocument,
  type ActorPortraitSourceSize,
  type PortraitAlphaBounds,
} from './types';
import { sanitizePortraitErrorCode } from './identity';

export const ACTOR_PORTRAIT_CACHE_COLLECTION = 'actor_portrait_cache';
export const ACTOR_PORTRAIT_LOCKS_COLLECTION = 'actor_portrait_locks';

export interface AcquireLeaseInput {
  id: string;
  personId: number;
  sourceImagePath: string;
  sourceSize: ActorPortraitSourceSize;
  sourceHash: string;
  pipelineVersion: string;
  githubPath: string;
  leaseOwner: string;
  leaseDurationMs: number;
  maxConcurrentJobs: number;
  windowBudget: number;
  windowMs: number;
  now?: Date;
}

export type AcquireLeaseReason =
  | 'acquired'
  | 'already_ready'
  | 'lease_busy'
  | 'cooldown'
  | 'concurrency_limit'
  | 'window_budget_exceeded'
  | 'duplicate_race'
  | 'db_unavailable';

export interface AcquireLeaseResult {
  acquired: boolean;
  reason: AcquireLeaseReason;
  existing?: ActorPortraitCacheDocument | null;
}

export interface MarkReadyInput {
  commitSha: string;
  blobSha: string;
  imageUrl: string;
  width: number;
  height: number;
  bytes: number;
  alphaBounds?: PortraitAlphaBounds | null;
  glowColor?: string | null;
  now?: Date;
}

export interface ActorPortraitStore {
  isConfigured(): boolean;
  findById(id: string): Promise<ActorPortraitCacheDocument | null>;
  tryAcquireLease(input: AcquireLeaseInput): Promise<AcquireLeaseResult>;
  renewLease(id: string, leaseOwner: string, leaseUntil: Date, now?: Date): Promise<boolean>;
  markReady(id: string, leaseOwner: string, data: MarkReadyInput): Promise<boolean>;
  markFailed(
    id: string,
    leaseOwner: string,
    errorCode: string,
    retryAfter: Date,
    now?: Date
  ): Promise<boolean>;
  withWriteLock<T>(
    lockKey: string,
    owner: string,
    ttlMs: number,
    maxWaitMs: number,
    fn: () => Promise<T>
  ): Promise<T>;
}

interface LockDocument {
  _id: string;
  owner?: string;
  leaseUntil?: Date;
  count?: number;
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

let indexesEnsured = false;

function isMongoConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);
}

function isDuplicateKeyError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  return code === 11000;
}

function assertMetadataOnlyReadyPayload(data: MarkReadyInput): void {
  if (!isSafePortraitImageUrl(data.imageUrl)) {
    throw new Error('UNSAFE_PORTRAIT_IMAGE_URL');
  }
  if (data.imageUrl.startsWith('data:') || data.imageUrl.length > 512) {
    throw new Error('FORBIDDEN_INLINE_IMAGE_DATA');
  }
  if (!Number.isFinite(data.width) || data.width <= 0 || !Number.isFinite(data.height) || data.height <= 0) {
    throw new Error('INVALID_IMAGE_DIMENSIONS');
  }
  if (!Number.isFinite(data.bytes) || data.bytes <= 0) {
    throw new Error('INVALID_IMAGE_BYTES');
  }
}

async function ensureIndexesOnce(): Promise<void> {
  if (indexesEnsured) return;
  try {
    const db = await getDb();
    const cacheCol = db.collection<ActorPortraitCacheDocument>(ACTOR_PORTRAIT_CACHE_COLLECTION);
    const locksCol = db.collection<LockDocument>(ACTOR_PORTRAIT_LOCKS_COLLECTION);

    // Note: No TTL index on actor_portrait_cache so ready portraits persist indefinitely.
    await Promise.all([
      cacheCol.createIndex({ personId: 1, updatedAt: -1 }, { background: true }),
      cacheCol.createIndex({ status: 1, leaseUntil: 1 }, { background: true }),
      locksCol.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, background: true }),
    ]);
    indexesEnsured = true;
  } catch {
    // Non-fatal: index creation can retry on subsequent operations.
  }
}

async function consumeGlobalWindowBudget(
  windowBudget: number,
  windowMs: number,
  now: Date
): Promise<boolean> {
  const db = await getDb();
  const locksCol = db.collection<LockDocument>(ACTOR_PORTRAIT_LOCKS_COLLECTION);
  const bucket = Math.floor(now.getTime() / windowMs);
  const windowKey = `actor_portrait_window:${windowMs}:${bucket}`;
  const expiresAt = new Date((bucket + 1) * windowMs + 60_000);

  const updated = await locksCol.findOneAndUpdate(
    { _id: windowKey, count: { $lt: windowBudget } },
    { $inc: { count: 1 }, $set: { updatedAt: now } },
    { returnDocument: 'after' }
  );
  if (updated) return true;

  try {
    await locksCol.insertOne({
      _id: windowKey,
      count: 1,
      expiresAt,
      createdAt: now,
      updatedAt: now,
    });
    return true;
  } catch (err) {
    if (!isDuplicateKeyError(err)) throw err;
    const retryUpdated = await locksCol.findOneAndUpdate(
      { _id: windowKey, count: { $lt: windowBudget } },
      { $inc: { count: 1 }, $set: { updatedAt: now } },
      { returnDocument: 'after' }
    );
    return Boolean(retryUpdated);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * MongoDB-backed distributed cache metadata and lease store for actor portraits.
 * Reuses FreePlix's existing `getDb()` connection (`freeplix` database).
 * Fails closed when MongoDB is unconfigured or unavailable so bots/traffic cannot
 * trigger unbounded AI inference or GitHub commits.
 */
export const mongoActorPortraitStore: ActorPortraitStore = {
  isConfigured(): boolean {
    return isMongoConfigured();
  },

  async findById(id: string): Promise<ActorPortraitCacheDocument | null> {
    if (!isMongoConfigured()) {
      throw new Error('DB_NOT_CONFIGURED');
    }
    const db = await getDb();
    void ensureIndexesOnce();
    const col = db.collection<ActorPortraitCacheDocument>(ACTOR_PORTRAIT_CACHE_COLLECTION);
    return col.findOne({ _id: id });
  },

  async tryAcquireLease(input: AcquireLeaseInput): Promise<AcquireLeaseResult> {
    if (!isMongoConfigured()) {
      return { acquired: false, reason: 'db_unavailable' };
    }

    const now = input.now ?? new Date();
    const leaseUntil = new Date(now.getTime() + input.leaseDurationMs);

    try {
      const db = await getDb();
      void ensureIndexesOnce();
      const col = db.collection<ActorPortraitCacheDocument>(ACTOR_PORTRAIT_CACHE_COLLECTION);

      // Fast check if already ready or actively locked / in cooldown before consuming global budget
      const existingPreCheck = await col.findOne({ _id: input.id });
      if (existingPreCheck) {
        if (existingPreCheck.status === 'ready') {
          return { acquired: false, reason: 'already_ready', existing: existingPreCheck };
        }
        if (
          existingPreCheck.status === 'processing' &&
          existingPreCheck.leaseUntil instanceof Date &&
          existingPreCheck.leaseUntil.getTime() > now.getTime()
        ) {
          return { acquired: false, reason: 'lease_busy', existing: existingPreCheck };
        }
        if (
          existingPreCheck.status === 'failed' &&
          existingPreCheck.retryAfter instanceof Date &&
          existingPreCheck.retryAfter.getTime() > now.getTime()
        ) {
          return { acquired: false, reason: 'cooldown', existing: existingPreCheck };
        }
      }

      // Global distributed concurrency guard
      const activeCount = await col.countDocuments({
        status: 'processing',
        leaseUntil: { $gt: now },
      });
      if (activeCount >= input.maxConcurrentJobs) {
        return { acquired: false, reason: 'concurrency_limit', existing: existingPreCheck };
      }

      // Global distributed per-window abuse/cost budget
      const withinWindow = await consumeGlobalWindowBudget(
        input.windowBudget,
        input.windowMs,
        now
      );
      if (!withinWindow) {
        return { acquired: false, reason: 'window_budget_exceeded', existing: existingPreCheck };
      }

      // Attempt atomic lease takeover on an existing non-ready, expired, past-cooldown row
      const claimed = await col.findOneAndUpdate(
        {
          _id: input.id,
          status: { $ne: 'ready' },
          $and: [
            {
              $or: [
                { leaseUntil: null },
                { leaseUntil: { $exists: false } },
                { leaseUntil: { $lte: now } },
              ],
            },
            {
              $or: [
                { retryAfter: null },
                { retryAfter: { $exists: false } },
                { retryAfter: { $lte: now } },
              ],
            },
          ],
        },
        {
          $set: {
            status: 'processing',
            leaseOwner: input.leaseOwner,
            leaseUntil,
            errorCode: null,
            updatedAt: now,
          },
          $inc: { attempts: 1 },
        },
        { returnDocument: 'after' }
      );

      if (claimed) {
        return { acquired: true, reason: 'acquired', existing: claimed };
      }

      // No claimable existing doc; attempt atomic insert for brand-new cache key
      const freshDoc: ActorPortraitCacheDocument = {
        _id: input.id,
        personId: input.personId,
        sourceImagePath: input.sourceImagePath,
        sourceSize: input.sourceSize,
        sourceHash: input.sourceHash,
        pipelineVersion: input.pipelineVersion,
        status: 'processing',
        githubPath: input.githubPath,
        leaseOwner: input.leaseOwner,
        leaseUntil,
        attempts: 1,
        retryAfter: null,
        errorCode: null,
        createdAt: now,
        updatedAt: now,
      };

      try {
        await col.insertOne(freshDoc);
        return { acquired: true, reason: 'acquired', existing: freshDoc };
      } catch (insertErr) {
        if (!isDuplicateKeyError(insertErr)) throw insertErr;
        const raced = await col.findOne({ _id: input.id });
        if (raced?.status === 'ready') {
          return { acquired: false, reason: 'already_ready', existing: raced };
        }
        return { acquired: false, reason: 'duplicate_race', existing: raced };
      }
    } catch {
      // Fail closed when cache/lock DB is inaccessible
      return { acquired: false, reason: 'db_unavailable' };
    }
  },

  async renewLease(
    id: string,
    leaseOwner: string,
    leaseUntil: Date,
    now: Date = new Date()
  ): Promise<boolean> {
    if (!isMongoConfigured()) return false;
    const db = await getDb();
    const col = db.collection<ActorPortraitCacheDocument>(ACTOR_PORTRAIT_CACHE_COLLECTION);
    const result = await col.updateOne(
      { _id: id, status: 'processing', leaseOwner },
      { $set: { leaseUntil, updatedAt: now } }
    );
    return result.modifiedCount === 1;
  },

  async markReady(id: string, leaseOwner: string, data: MarkReadyInput): Promise<boolean> {
    assertMetadataOnlyReadyPayload(data);
    if (!isMongoConfigured()) {
      throw new Error('DB_NOT_CONFIGURED');
    }
    const now = data.now ?? new Date();
    const db = await getDb();
    const col = db.collection<ActorPortraitCacheDocument>(ACTOR_PORTRAIT_CACHE_COLLECTION);
    const safeBounds = parsePortraitAlphaBounds(data.alphaBounds);
    const safeGlow = isSafeHeroGlowColor(data.glowColor) ? data.glowColor : null;
    const result = await col.updateOne(
      { _id: id, status: 'processing', leaseOwner },
      {
        $set: {
          status: 'ready',
          commitSha: data.commitSha,
          blobSha: data.blobSha,
          imageUrl: data.imageUrl,
          width: Math.round(data.width),
          height: Math.round(data.height),
          bytes: Math.round(data.bytes),
          ...(safeBounds ? { alphaBounds: safeBounds } : {}),
          ...(safeGlow ? { glowColor: safeGlow } : {}),
          leaseOwner: null,
          leaseUntil: null,
          retryAfter: null,
          errorCode: null,
          updatedAt: now,
        },
      }
    );
    return result.modifiedCount === 1;
  },

  async markFailed(
    id: string,
    leaseOwner: string,
    errorCode: string,
    retryAfter: Date,
    now: Date = new Date()
  ): Promise<boolean> {
    if (!isMongoConfigured()) return false;
    const db = await getDb();
    const col = db.collection<ActorPortraitCacheDocument>(ACTOR_PORTRAIT_CACHE_COLLECTION);
    const sanitized = sanitizePortraitErrorCode(errorCode);
    const result = await col.updateOne(
      { _id: id, status: 'processing', leaseOwner },
      {
        $set: {
          status: 'failed',
          errorCode: sanitized,
          retryAfter,
          leaseOwner: null,
          leaseUntil: null,
          updatedAt: now,
        },
      }
    );
    return result.modifiedCount === 1;
  },

  async withWriteLock<T>(
    lockKey: string,
    owner: string,
    ttlMs: number,
    maxWaitMs: number,
    fn: () => Promise<T>
  ): Promise<T> {
    if (!isMongoConfigured()) {
      throw new Error('DB_NOT_CONFIGURED');
    }
    const db = await getDb();
    const locksCol = db.collection<LockDocument>(ACTOR_PORTRAIT_LOCKS_COLLECTION);
    const fullKey = `actor_portrait_write_lock:${lockKey}`;
    const deadline = Date.now() + Math.max(0, maxWaitMs);

    let acquired = false;
    while (!acquired) {
      const now = new Date();
      const leaseUntil = new Date(now.getTime() + ttlMs);
      const expiresAt = new Date(now.getTime() + Math.max(ttlMs * 2, 60_000));

      const taken = await locksCol.findOneAndUpdate(
        {
          _id: fullKey,
          $or: [{ leaseUntil: { $lte: now } }, { leaseUntil: { $exists: false } }],
        },
        {
          $set: { owner, leaseUntil, expiresAt, updatedAt: now },
        },
        { returnDocument: 'after' }
      );

      if (taken) {
        acquired = true;
        break;
      }

      try {
        await locksCol.insertOne({
          _id: fullKey,
          owner,
          leaseUntil,
          expiresAt,
          createdAt: now,
          updatedAt: now,
        });
        acquired = true;
        break;
      } catch (err) {
        if (!isDuplicateKeyError(err)) throw err;
      }

      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        throw new Error('WRITE_LOCK_TIMEOUT');
      }
      const jitter = 60 + Math.floor(Math.random() * 80);
      await sleep(Math.min(jitter, remaining));
    }

    try {
      return await fn();
    } finally {
      try {
        await locksCol.deleteOne({ _id: fullKey, owner });
      } catch {
        // Best-effort release; TTL expiry acts as safety net.
      }
    }
  },
};
