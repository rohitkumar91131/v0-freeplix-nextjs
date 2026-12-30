import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {
  clearWarmActorPortraitCache,
  resolveActorPortrait,
  type PortraitLogEntry,
} from '@/lib/actor-portrait/server';
import type { ActorPortraitConfig } from '@/lib/actor-portrait/config';
import type {
  AcquireLeaseInput,
  AcquireLeaseResult,
  ActorPortraitStore,
  MarkReadyInput,
} from '@/lib/actor-portrait/cache';
import {
  GithubPortraitError,
  type ActorPortraitGithubClient,
  type CommitNewPortraitInput,
  type CommittedPortraitMetadata,
} from '@/lib/actor-portrait/github';
import {
  PortraitProcessingError,
  type ProcessedPortraitResult,
} from '@/lib/actor-portrait/process';
import { buildPortraitDeliveryUrl, computePortraitSourceHash } from '@/lib/actor-portrait/identity';
import type { ActorPortraitCacheDocument } from '@/lib/actor-portrait/types';

function makeTestConfig(overrides: Partial<ActorPortraitConfig> = {}): ActorPortraitConfig {
  return {
    enabled: true,
    githubToken: 'ghp_test_super_secret_token_do_not_log',
    githubOwner: 'rohitkumar91131',
    githubRepo: 'freeplix-actor-images',
    githubBranch: 'main',
    pipelineVersion: 'v1',
    ssrBudgetMs: 4000,
    maxJobs: 2,
    windowBudget: 20,
    windowMs: 600_000,
    model: 'small',
    delivery: 'raw',
    ...overrides,
  };
}

async function makeFakeProcessedWebp(): Promise<ProcessedPortraitResult> {
  const rgba = Buffer.alloc(100 * 150 * 4);
  for (let y = 0; y < 150; y += 1) {
    for (let x = 0; x < 100; x += 1) {
      const idx = (y * 100 + x) * 4;
      rgba[idx] = 180;
      rgba[idx + 1] = 140;
      rgba[idx + 2] = 120;
      rgba[idx + 3] = x >= 25 && x <= 75 && y >= 15 ? 255 : 0;
    }
  }
  const buffer = await sharp(rgba, { raw: { width: 100, height: 150, channels: 4 } })
    .webp({ quality: 85, alphaQuality: 100 })
    .toBuffer();
  return {
    buffer,
    width: 100,
    height: 150,
    bytes: buffer.byteLength,
    alphaStats: {
      transparentRatio: 0.55,
      opaqueRatio: 0.45,
      semiTransparentRatio: 0,
      foregroundCenterRatio: 0.9,
      borderOpaqueRatio: 0,
    },
  };
}

class InMemoryPortraitStore implements ActorPortraitStore {
  docs = new Map<string, ActorPortraitCacheDocument>();
  windowCounts = new Map<number, number>();
  writeLockQueue: Promise<void> = Promise.resolve();
  failReads = false;
  failMarkReady = false;
  configured = true;

  isConfigured(): boolean {
    return this.configured;
  }

  async findById(id: string): Promise<ActorPortraitCacheDocument | null> {
    if (this.failReads) throw new Error('MONGO_OUTAGE');
    return this.docs.get(id) ?? null;
  }

  async tryAcquireLease(input: AcquireLeaseInput): Promise<AcquireLeaseResult> {
    if (!this.configured || this.failReads) {
      return { acquired: false, reason: 'db_unavailable' };
    }
    const now = input.now ?? new Date();
    const existing = this.docs.get(input.id);

    if (existing) {
      if (existing.status === 'ready') {
        return { acquired: false, reason: 'already_ready', existing };
      }
      if (
        existing.status === 'processing' &&
        existing.leaseUntil &&
        existing.leaseUntil.getTime() > now.getTime()
      ) {
        return { acquired: false, reason: 'lease_busy', existing };
      }
      if (
        existing.status === 'failed' &&
        existing.retryAfter &&
        existing.retryAfter.getTime() > now.getTime()
      ) {
        return { acquired: false, reason: 'cooldown', existing };
      }
    }

    let activeCount = 0;
    for (const d of this.docs.values()) {
      if (d.status === 'processing' && d.leaseUntil && d.leaseUntil.getTime() > now.getTime()) {
        activeCount += 1;
      }
    }
    if (activeCount >= input.maxConcurrentJobs) {
      return { acquired: false, reason: 'concurrency_limit', existing };
    }

    const bucket = Math.floor(now.getTime() / input.windowMs);
    const used = this.windowCounts.get(bucket) ?? 0;
    if (used >= input.windowBudget) {
      return { acquired: false, reason: 'window_budget_exceeded', existing };
    }
    this.windowCounts.set(bucket, used + 1);

    const leaseUntil = new Date(now.getTime() + input.leaseDurationMs);
    const nextDoc: ActorPortraitCacheDocument = existing
      ? {
          ...existing,
          status: 'processing',
          leaseOwner: input.leaseOwner,
          leaseUntil,
          attempts: existing.attempts + 1,
          errorCode: null,
          updatedAt: now,
        }
      : {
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

    this.docs.set(input.id, nextDoc);
    return { acquired: true, reason: 'acquired', existing: nextDoc };
  }

  async renewLease(
    id: string,
    leaseOwner: string,
    leaseUntil: Date,
    now: Date = new Date()
  ): Promise<boolean> {
    const doc = this.docs.get(id);
    if (!doc || doc.status !== 'processing' || doc.leaseOwner !== leaseOwner) return false;
    this.docs.set(id, { ...doc, leaseUntil, updatedAt: now });
    return true;
  }

  async markReady(id: string, leaseOwner: string, data: MarkReadyInput): Promise<boolean> {
    if (this.failMarkReady) throw new Error('MONGO_WRITE_FAILED');
    const doc = this.docs.get(id);
    if (!doc || doc.status !== 'processing' || doc.leaseOwner !== leaseOwner) return false;
    this.docs.set(id, {
      ...doc,
      status: 'ready',
      commitSha: data.commitSha,
      blobSha: data.blobSha,
      imageUrl: data.imageUrl,
      width: data.width,
      height: data.height,
      bytes: data.bytes,
      leaseOwner: null,
      leaseUntil: null,
      retryAfter: null,
      errorCode: null,
      updatedAt: data.now ?? new Date(),
    });
    return true;
  }

  async markFailed(
    id: string,
    leaseOwner: string,
    errorCode: string,
    retryAfter: Date,
    now: Date = new Date()
  ): Promise<boolean> {
    const doc = this.docs.get(id);
    if (!doc || doc.status !== 'processing' || doc.leaseOwner !== leaseOwner) return false;
    this.docs.set(id, {
      ...doc,
      status: 'failed',
      errorCode,
      retryAfter,
      leaseOwner: null,
      leaseUntil: null,
      updatedAt: now,
    });
    return true;
  }

  async withWriteLock<T>(
    _lockKey: string,
    _owner: string,
    _ttlMs: number,
    _maxWaitMs: number,
    fn: () => Promise<T>
  ): Promise<T> {
    const prev = this.writeLockQueue;
    let release!: () => void;
    this.writeLockQueue = new Promise<void>((r) => {
      release = r;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

class InMemoryGithubClient implements ActorPortraitGithubClient {
  files = new Map<string, CommittedPortraitMetadata>();
  checkCalls = 0;
  commitCalls = 0;
  nextCommitError: Error | null = null;
  commitDelayMs = 0;
  private commitCounter = 0;

  async checkExistingPortrait(githubPath: string): Promise<CommittedPortraitMetadata | null> {
    this.checkCalls += 1;
    return this.files.get(githubPath) ?? null;
  }

  async commitNewPortrait(input: CommitNewPortraitInput): Promise<CommittedPortraitMetadata> {
    this.commitCalls += 1;
    if (this.commitDelayMs > 0) {
      await new Promise((r) => setTimeout(r, this.commitDelayMs));
    }
    if (this.nextCommitError) {
      const err = this.nextCommitError;
      this.nextCommitError = null;
      throw err;
    }
    const existing = this.files.get(input.githubPath);
    if (existing) return { ...existing, reused: true };

    this.commitCounter += 1;
    const commitSha = this.commitCounter.toString(16).padStart(40, '0');
    const blobSha = (this.commitCounter + 1000).toString(16).padStart(40, 'b');
    const imageUrl = buildPortraitDeliveryUrl({
      owner: 'rohitkumar91131',
      repo: 'freeplix-actor-images',
      commitSha,
      githubPath: input.githubPath,
      delivery: 'raw',
    });
    const meta: CommittedPortraitMetadata = {
      commitSha,
      blobSha,
      githubPath: input.githubPath,
      imageUrl,
      bytes: input.data.byteLength,
      width: 100,
      height: 150,
      reused: false,
    };
    this.files.set(input.githubPath, meta);
    return meta;
  }
}

describe('Actor portrait SSR orchestrator, caching, concurrency, and failure recovery', () => {
  beforeEach(() => {
    clearWarmActorPortraitCache();
  });

  it('returns original portrait with zero DB/GitHub/AI calls when disabled or missing source', async () => {
    const store = new InMemoryPortraitStore();
    const github = new InMemoryGithubClient();
    let processCalls = 0;

    const disabledResult = await resolveActorPortrait({
      personId: 500,
      profilePath: '/tom.jpg',
      config: makeTestConfig({ enabled: false }),
      store,
      githubClient: github,
      processPortraitImpl: async () => {
        processCalls += 1;
        return makeFakeProcessedWebp();
      },
      disableLogging: true,
    });

    assert.equal(disabledResult.mode, 'original');
    assert.equal(disabledResult.imageUrl, 'https://image.tmdb.org/t/p/w500/tom.jpg');
    assert.equal(processCalls, 0);
    assert.equal(github.checkCalls, 0);
    assert.equal(store.docs.size, 0);

    const missingPathResult = await resolveActorPortrait({
      personId: 500,
      profilePath: null,
      config: makeTestConfig(),
      store,
      githubClient: github,
      disableLogging: true,
    });
    assert.equal(missingPathResult.mode, 'original');
    assert.equal(missingPathResult.imageUrl, null);
  });

  it('generates once on miss, stores metadata-only Mongo doc, and reuses across restart with zero AI/GitHub calls', async () => {
    const store = new InMemoryPortraitStore();
    const github = new InMemoryGithubClient();
    const config = makeTestConfig();
    let processCalls = 0;

    const first = await resolveActorPortrait({
      personId: 287,
      profilePath: '/brad.jpg',
      config,
      store,
      githubClient: github,
      processPortraitImpl: async () => {
        processCalls += 1;
        return makeFakeProcessedWebp();
      },
      disableLogging: true,
    });

    assert.equal(first.mode, 'cutout');
    assert.ok(first.imageUrl?.startsWith('https://raw.githubusercontent.com/rohitkumar91131/freeplix-actor-images/'));
    assert.equal(first.fallbackUrl, 'https://image.tmdb.org/t/p/w500/brad.jpg');
    assert.equal(processCalls, 1);
    assert.equal(github.commitCalls, 1);

    // Verify Mongo document has metadata only — no Base64, no binary, no data URL
    assert.equal(store.docs.size, 1);
    const savedDoc = Array.from(store.docs.values())[0];
    assert.equal(savedDoc.status, 'ready');
    assert.equal(savedDoc.personId, 287);
    assert.equal(savedDoc.sourceImagePath, '/brad.jpg');
    assert.ok(savedDoc.imageUrl && !savedDoc.imageUrl.startsWith('data:'));
    const serialized = JSON.stringify(savedDoc);
    assert.ok(serialized.length < 1024, 'Mongo metadata doc must remain compact without binary payloads');

    // Warm hit: zero AI, zero GitHub, zero new commits
    const warm = await resolveActorPortrait({
      personId: 287,
      profilePath: '/brad.jpg',
      config,
      store,
      githubClient: github,
      processPortraitImpl: async () => {
        processCalls += 1;
        return makeFakeProcessedWebp();
      },
      disableLogging: true,
    });
    assert.equal(warm.imageUrl, first.imageUrl);
    assert.equal(processCalls, 1);
    assert.equal(github.commitCalls, 1);

    // Simulate server restart by clearing warm memory cache -> reads Mongo directly, still zero AI & zero GitHub!
    clearWarmActorPortraitCache();
    const githubChecksBeforeRestart = github.checkCalls;
    const afterRestart = await resolveActorPortrait({
      personId: 287,
      profilePath: '/brad.jpg',
      config,
      store,
      githubClient: github,
      processPortraitImpl: async () => {
        processCalls += 1;
        return makeFakeProcessedWebp();
      },
      disableLogging: true,
    });
    assert.equal(afterRestart.mode, 'cutout');
    assert.equal(afterRestart.imageUrl, first.imageUrl);
    assert.equal(processCalls, 1);
    assert.equal(github.checkCalls, githubChecksBeforeRestart);
    assert.equal(github.commitCalls, 1);
  });

  it('deduplicates concurrent requests for the same actor and creates a new immutable URL on source/version change', async () => {
    const store = new InMemoryPortraitStore();
    const github = new InMemoryGithubClient();
    const config = makeTestConfig();
    let processCalls = 0;

    const slowProcess = async () => {
      processCalls += 1;
      await new Promise((r) => setTimeout(r, 40));
      return makeFakeProcessedWebp();
    };

    // 5 concurrent requests for the exact same actor
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        resolveActorPortrait({
          personId: 6193,
          profilePath: '/leo.jpg',
          config,
          store,
          githubClient: github,
          processPortraitImpl: slowProcess,
          disableLogging: true,
        })
      )
    );

    assert.equal(processCalls, 1);
    assert.equal(github.commitCalls, 1);
    for (const r of results) {
      assert.equal(r.mode, 'cutout');
      assert.equal(r.imageUrl, results[0].imageUrl);
    }

    // Source profile_path change -> new immutable path and cache key
    const updatedSource = await resolveActorPortrait({
      personId: 6193,
      profilePath: '/leo_new_headshot.jpg',
      config,
      store,
      githubClient: github,
      processPortraitImpl: slowProcess,
      disableLogging: true,
    });
    assert.equal(updatedSource.mode, 'cutout');
    assert.notEqual(updatedSource.imageUrl, results[0].imageUrl);
    assert.equal(github.commitCalls, 2);

    // Pipeline version bump -> new immutable path and cache key
    const v2Result = await resolveActorPortrait({
      personId: 6193,
      profilePath: '/leo.jpg',
      config: makeTestConfig({ pipelineVersion: 'v2' }),
      store,
      githubClient: github,
      processPortraitImpl: slowProcess,
      disableLogging: true,
    });
    assert.equal(v2Result.mode, 'cutout');
    assert.equal(v2Result.pipelineVersion, 'v2');
    assert.notEqual(v2Result.imageUrl, results[0].imageUrl);
    assert.equal(github.commitCalls, 3);
  });

  it('recovers orphaned GitHub commit after Mongo markReady failure without creating a duplicate commit', async () => {
    const store = new InMemoryPortraitStore();
    const github = new InMemoryGithubClient();
    const config = makeTestConfig();
    let processCalls = 0;

    // Simulate Mongo failure right after GitHub commit succeeds
    store.failMarkReady = true;
    let currentTime = new Date('2026-12-30T10:00:00Z');

    const firstAttempt = await resolveActorPortrait({
      personId: 9001,
      profilePath: '/orphan.jpg',
      config,
      store,
      githubClient: github,
      processPortraitImpl: async () => {
        processCalls += 1;
        return makeFakeProcessedWebp();
      },
      now: () => currentTime,
      disableLogging: true,
    });

    assert.equal(firstAttempt.mode, 'original');
    assert.equal(processCalls, 1);
    assert.equal(github.commitCalls, 1);
    assert.equal(github.files.size, 1);

    // Mongo recovers and cooldown elapses -> next SSR request recovers existing deterministic file
    store.failMarkReady = false;
    currentTime = new Date('2026-12-30T10:10:00Z');

    const recovered = await resolveActorPortrait({
      personId: 9001,
      profilePath: '/orphan.jpg',
      config,
      store,
      githubClient: github,
      processPortraitImpl: async () => {
        processCalls += 1;
        return makeFakeProcessedWebp();
      },
      now: () => currentTime,
      disableLogging: true,
    });

    assert.equal(recovered.mode, 'cutout');
    assert.equal(processCalls, 1, 'must NOT re-run AI inference when recovering orphaned file');
    assert.equal(github.commitCalls, 1, 'must NOT create a duplicate GitHub commit');
  });

  it('fails closed on DB outage, respects window budget, aborts on timeout, and never logs secrets on auth errors', async () => {
    const logs: PortraitLogEntry[] = [];
    const config = makeTestConfig({ ssrBudgetMs: 500, windowBudget: 1 });

    // 1. DB outage -> fail closed (zero AI, zero GitHub)
    const downStore = new InMemoryPortraitStore();
    downStore.failReads = true;
    const github = new InMemoryGithubClient();
    let processCalls = 0;

    const dbOutageResult = await resolveActorPortrait({
      personId: 101,
      profilePath: '/a.jpg',
      config,
      store: downStore,
      githubClient: github,
      processPortraitImpl: async () => {
        processCalls += 1;
        return makeFakeProcessedWebp();
      },
      logger: (entry) => logs.push(entry),
    });
    assert.equal(dbOutageResult.mode, 'original');
    assert.equal(processCalls, 0);
    assert.equal(github.commitCalls, 0);

    // 2. Timeout -> real AbortSignal fires and falls back to original
    const timeoutStore = new InMemoryPortraitStore();
    let signalAborted = false;
    const timeoutResult = await resolveActorPortrait({
      personId: 102,
      profilePath: '/slow.jpg',
      config: makeTestConfig({ ssrBudgetMs: 500 }),
      store: timeoutStore,
      githubClient: github,
      processPortraitImpl: async ({ signal }) =>
        new Promise<ProcessedPortraitResult>((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            signalAborted = true;
            reject(new PortraitProcessingError('TIMEOUT'));
          });
        }),
      logger: (entry) => logs.push(entry),
    });
    assert.equal(timeoutResult.mode, 'original');
    assert.equal(signalAborted, true);

    // 3. GitHub 401 auth failure -> stores cooldown, never leaks token in logs or Mongo doc
    const authStore = new InMemoryPortraitStore();
    const authGithub = new InMemoryGithubClient();
    authGithub.nextCommitError = new GithubPortraitError(
      'GITHUB_AUTH_ERROR',
      401,
      undefined,
      `Bad credentials for ${config.githubToken}`
    );

    const authFail = await resolveActorPortrait({
      personId: 103,
      profilePath: '/auth.jpg',
      config,
      store: authStore,
      githubClient: authGithub,
      processPortraitImpl: async () => makeFakeProcessedWebp(),
      logger: (entry) => logs.push(entry),
    });
    assert.equal(authFail.mode, 'original');
    const authDoc = Array.from(authStore.docs.values())[0];
    assert.equal(authDoc.status, 'failed');
    assert.equal(authDoc.errorCode, 'GITHUB_AUTH_ERROR');
    assert.ok(authDoc.retryAfter && authDoc.retryAfter.getTime() > Date.now());

    // Confirm secret token never appeared in any log entry or Mongo document
    const combinedOutput = JSON.stringify({ logs, docs: Array.from(authStore.docs.values()) });
    assert.equal(combinedOutput.includes(config.githubToken), false);

    // 4. Global per-window abuse cap blocks second distinct actor in the same window
    const budgetStore = new InMemoryPortraitStore();
    const budgetGithub = new InMemoryGithubClient();
    const firstActor = await resolveActorPortrait({
      personId: 201,
      profilePath: '/actor1.jpg',
      config: makeTestConfig({ windowBudget: 1 }),
      store: budgetStore,
      githubClient: budgetGithub,
      processPortraitImpl: async () => makeFakeProcessedWebp(),
      disableLogging: true,
    });
    assert.equal(firstActor.mode, 'cutout');

    const secondActorBlocked = await resolveActorPortrait({
      personId: 202,
      profilePath: '/actor2.jpg',
      config: makeTestConfig({ windowBudget: 1 }),
      store: budgetStore,
      githubClient: budgetGithub,
      processPortraitImpl: async () => makeFakeProcessedWebp(),
      disableLogging: true,
    });
    assert.equal(secondActorBlocked.mode, 'original');
    assert.equal(budgetGithub.commitCalls, 1);
  });

  it('rejects stale fencing token updates when lease was taken over by another owner', async () => {
    const store = new InMemoryPortraitStore();
    const hash = computePortraitSourceHash('/race.jpg', 'w500');
    const cacheId = `777:v1:${hash}`;
    const t0 = new Date('2026-12-30T12:00:00Z');
    const tExpired = new Date('2026-12-30T12:05:00Z');

    const ownerA = await store.tryAcquireLease({
      id: cacheId,
      personId: 777,
      sourceImagePath: '/race.jpg',
      sourceSize: 'w500',
      sourceHash: hash,
      pipelineVersion: 'v1',
      githubPath: `actors/777/v1-${hash}.webp`,
      leaseOwner: 'owner-a',
      leaseDurationMs: 10_000,
      maxConcurrentJobs: 2,
      windowBudget: 10,
      windowMs: 600_000,
      now: t0,
    });
    assert.equal(ownerA.acquired, true);

    // Owner B takes over after expiry
    const ownerB = await store.tryAcquireLease({
      id: cacheId,
      personId: 777,
      sourceImagePath: '/race.jpg',
      sourceSize: 'w500',
      sourceHash: hash,
      pipelineVersion: 'v1',
      githubPath: `actors/777/v1-${hash}.webp`,
      leaseOwner: 'owner-b',
      leaseDurationMs: 10_000,
      maxConcurrentJobs: 2,
      windowBudget: 10,
      windowMs: 600_000,
      now: tExpired,
    });
    assert.equal(ownerB.acquired, true);

    // Stale owner A must NOT be allowed to markReady or markFailed
    const staleWrite = await store.markReady(cacheId, 'owner-a', {
      commitSha: '1'.repeat(40),
      blobSha: '2'.repeat(40),
      imageUrl: `https://raw.githubusercontent.com/rohitkumar91131/freeplix-actor-images/${'1'.repeat(40)}/actors/777/v1-${hash}.webp`,
      width: 500,
      height: 750,
      bytes: 50_000,
    });
    assert.equal(staleWrite, false);
    assert.equal(store.docs.get(cacheId)?.status, 'processing');
    assert.equal(store.docs.get(cacheId)?.leaseOwner, 'owner-b');
  });
});
