import 'server-only';
import { Octokit } from '@octokit/rest';
import type { ActorPortraitConfig } from './config';
import {
  buildPortraitDeliveryUrl,
  isValidCommitSha,
  isValidGithubPortraitPath,
  isValidPersonId,
} from './identity';
import {
  MAX_INPUT_PIXELS,
  MAX_OUTPUT_WEBP_BYTES,
  isWebpBuffer,
} from './process';

export interface CommittedPortraitMetadata {
  commitSha: string;
  blobSha: string;
  githubPath: string;
  imageUrl: string;
  bytes: number;
  width?: number;
  height?: number;
  reused?: boolean;
}

export interface CommitNewPortraitInput {
  githubPath: string;
  data: Buffer;
  personId: number;
  signal: AbortSignal;
}

export interface ActorPortraitGithubClient {
  checkExistingPortrait(
    githubPath: string,
    signal: AbortSignal
  ): Promise<CommittedPortraitMetadata | null>;
  commitNewPortrait(input: CommitNewPortraitInput): Promise<CommittedPortraitMetadata>;
}

export class GithubPortraitError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly retryAfterMs?: number;

  constructor(code: string, status?: number, retryAfterMs?: number, message?: string) {
    super(message || code);
    this.name = 'GithubPortraitError';
    this.code = code;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

function getHttpStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const status = (err as { status?: unknown }).status;
  return typeof status === 'number' ? status : undefined;
}

function getRetryAfterMs(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const headers = (err as { response?: { headers?: Record<string, string | undefined> } })
    .response?.headers;
  if (!headers) return undefined;
  const retryAfter = headers['retry-after'];
  if (retryAfter) {
    const seconds = Number.parseInt(retryAfter, 10);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, 60 * 60 * 1000);
    }
  }
  const remaining = headers['x-ratelimit-remaining'];
  const reset = headers['x-ratelimit-reset'];
  if (remaining === '0' && reset) {
    const resetSec = Number.parseInt(reset, 10);
    if (Number.isFinite(resetSec)) {
      const deltaMs = resetSec * 1000 - Date.now();
      if (deltaMs > 0) return Math.min(deltaMs, 60 * 60 * 1000);
    }
  }
  return undefined;
}

function isRateLimitError(status: number | undefined, err: unknown): boolean {
  if (status === 429) return true;
  if (status !== 403) return false;
  const headers = (err as { response?: { headers?: Record<string, string | undefined> } })
    ?.response?.headers;
  if (headers?.['x-ratelimit-remaining'] === '0' || headers?.['retry-after']) {
    return true;
  }
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return msg.includes('rate limit') || msg.includes('secondary rate');
}

function sleepAbortable(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.reject(new GithubPortraitError('TIMEOUT'));
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new GithubPortraitError('TIMEOUT'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function readBoundedAsset(
  response: Response,
  maxBytes: number,
  signal: AbortSignal
): Promise<Buffer> {
  if (!response.body) {
    const ab = await response.arrayBuffer();
    if (ab.byteLength === 0 || ab.byteLength > maxBytes) {
      throw new GithubPortraitError('ASSET_INVALID_SIZE');
    }
    return Buffer.from(ab);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      if (signal.aborted) {
        await reader.cancel().catch(() => {});
        throw new GithubPortraitError('TIMEOUT');
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new GithubPortraitError('ASSET_INVALID_SIZE');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (total === 0) throw new GithubPortraitError('ASSET_EMPTY');
  return Buffer.concat(chunks, total);
}

/**
 * Verifies that a committed portrait URL is publicly reachable and returns a valid WebP
 * with alpha before marking the cache document ready.
 */
export async function verifyCommittedPortraitUrl(
  imageUrl: string,
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch,
  inspectImage = false
): Promise<{ ok: boolean; width?: number; height?: number; bytes?: number }> {
  const maxAttempts = 2;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (signal.aborted) return { ok: false };
    try {
      const response = await fetchImpl(imageUrl, {
        method: inspectImage ? 'GET' : 'HEAD',
        redirect: 'follow',
        signal,
      });

      if (response.ok) {
        if (!inspectImage) {
          return { ok: true };
        }
        const buf = await readBoundedAsset(response, MAX_OUTPUT_WEBP_BYTES, signal);
        if (!isWebpBuffer(buf)) return { ok: false };
        const sharpMod = await import('sharp');
        const meta = await sharpMod.default(buf, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
        if (meta.format !== 'webp' || !meta.hasAlpha || !meta.width || !meta.height) {
          return { ok: false };
        }
        return {
          ok: true,
          width: meta.width,
          height: meta.height,
          bytes: buf.byteLength,
        };
      }

      // Some CDNs reject HEAD; fall back to GET on 405
      if (!inspectImage && response.status === 405) {
        const getRes = await fetchImpl(imageUrl, { method: 'GET', redirect: 'follow', signal });
        if (getRes.ok) {
          await getRes.body?.cancel().catch(() => {});
          return { ok: true };
        }
      }
    } catch {
      if (signal.aborted) return { ok: false };
    }

    if (attempt + 1 < maxAttempts) {
      try {
        await sleepAbortable(180, signal);
      } catch {
        return { ok: false };
      }
    }
  }

  return { ok: false };
}

export interface CreateGithubClientOptions {
  fetchImpl?: typeof fetch;
  octokit?: Octokit;
}

/**
 * Creates a server-only GitHub Contents API client scoped to the configured portrait repository.
 * Commits immutable versioned WebP files directly via REST API (no local git clone or CLI).
 */
export function createActorPortraitGithubClient(
  config: ActorPortraitConfig,
  options: CreateGithubClientOptions = {}
): ActorPortraitGithubClient {
  const fetchImpl = options.fetchImpl ?? fetch;
  const octokit =
    options.octokit ??
    new Octokit({
      auth: config.githubToken,
      request: {
        fetch: fetchImpl,
      },
    });

  const owner = config.githubOwner;
  const repo = config.githubRepo;
  const branch = config.githubBranch;
  const delivery = config.delivery;

  async function resolveCommitShaForExistingFile(
    githubPath: string,
    signal: AbortSignal
  ): Promise<string | null> {
    try {
      const commitsRes = await octokit.rest.repos.listCommits({
        owner,
        repo,
        path: githubPath,
        sha: branch,
        per_page: 1,
        request: { signal },
      });
      const latestSha = commitsRes.data[0]?.sha;
      if (isValidCommitSha(latestSha)) {
        return latestSha;
      }
    } catch (err) {
      const status = getHttpStatus(err);
      if (status === 401) throw new GithubPortraitError('GITHUB_AUTH_ERROR', 401);
      if (isRateLimitError(status, err)) {
        throw new GithubPortraitError('GITHUB_RATE_LIMITED', status, getRetryAfterMs(err));
      }
      if (status === 403) throw new GithubPortraitError('GITHUB_FORBIDDEN', 403);
    }

    // Fallback: get branch head commit and verify file exists specifically at that commit
    const branchRes = await octokit.rest.repos.getBranch({
      owner,
      repo,
      branch,
      request: { signal },
    });
    const headSha = branchRes.data.commit?.sha;
    if (!isValidCommitSha(headSha)) return null;

    const verifyAtCommit = await octokit.rest.repos.getContent({
      owner,
      repo,
      path: githubPath,
      ref: headSha,
      request: { signal },
    });
    if (Array.isArray(verifyAtCommit.data) || verifyAtCommit.data.type !== 'file') {
      return null;
    }
    return headSha;
  }

  async function checkExistingPortrait(
    githubPath: string,
    signal: AbortSignal
  ): Promise<CommittedPortraitMetadata | null> {
    if (!isValidGithubPortraitPath(githubPath)) {
      throw new GithubPortraitError('INVALID_GITHUB_PATH');
    }

    let contentData: Awaited<ReturnType<typeof octokit.rest.repos.getContent>>['data'];
    try {
      const res = await octokit.rest.repos.getContent({
        owner,
        repo,
        path: githubPath,
        ref: branch,
        request: { signal },
      });
      contentData = res.data;
    } catch (err) {
      if (signal.aborted) throw new GithubPortraitError('TIMEOUT');
      const status = getHttpStatus(err);
      if (status === 404) return null;
      if (status === 401) throw new GithubPortraitError('GITHUB_AUTH_ERROR', 401);
      if (isRateLimitError(status, err)) {
        throw new GithubPortraitError('GITHUB_RATE_LIMITED', status, getRetryAfterMs(err));
      }
      if (status === 403) throw new GithubPortraitError('GITHUB_FORBIDDEN', 403);
      throw new GithubPortraitError('GITHUB_LOOKUP_FAILED', status);
    }

    if (
      Array.isArray(contentData) ||
      contentData.type !== 'file' ||
      !contentData.sha ||
      typeof contentData.size !== 'number' ||
      contentData.size <= 0 ||
      contentData.size > MAX_OUTPUT_WEBP_BYTES
    ) {
      return null;
    }

    const commitSha = await resolveCommitShaForExistingFile(githubPath, signal);
    if (!commitSha) {
      throw new GithubPortraitError('GITHUB_COMMIT_METADATA_MISSING');
    }

    const imageUrl = buildPortraitDeliveryUrl({
      owner,
      repo,
      commitSha,
      githubPath,
      delivery,
    });

    const verified = await verifyCommittedPortraitUrl(imageUrl, signal, fetchImpl, true);
    if (!verified.ok) {
      throw new GithubPortraitError('EXISTING_ASSET_UNREACHABLE');
    }

    return {
      commitSha,
      blobSha: contentData.sha,
      githubPath,
      imageUrl,
      bytes: verified.bytes ?? contentData.size,
      width: verified.width,
      height: verified.height,
      reused: true,
    };
  }

  async function commitNewPortrait(
    input: CommitNewPortraitInput
  ): Promise<CommittedPortraitMetadata> {
    const { githubPath, data, personId, signal } = input;
    if (!isValidPersonId(personId)) {
      throw new GithubPortraitError('INVALID_PERSON_ID');
    }
    if (!isValidGithubPortraitPath(githubPath)) {
      throw new GithubPortraitError('INVALID_GITHUB_PATH');
    }
    if (!Buffer.isBuffer(data) || data.byteLength === 0 || data.byteLength > MAX_OUTPUT_WEBP_BYTES) {
      throw new GithubPortraitError('INVALID_UPLOAD_BUFFER');
    }
    if (!isWebpBuffer(data)) {
      throw new GithubPortraitError('INVALID_UPLOAD_FORMAT');
    }

    const maxAttempts = 3;
    const base64Content = data.toString('base64');

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      if (signal.aborted) {
        throw new GithubPortraitError('TIMEOUT');
      }

      try {
        // No `sha` parameter: every versioned path is immutable and newly created.
        const response = await octokit.rest.repos.createOrUpdateFileContents({
          owner,
          repo,
          branch,
          path: githubPath,
          message: `chore(assets): add actor ${personId} portrait`,
          content: base64Content,
          request: { signal },
        });

        const commitSha = response.data.commit?.sha;
        const blobSha = response.data.content?.sha;
        if (!isValidCommitSha(commitSha) || !blobSha) {
          throw new GithubPortraitError('GITHUB_COMMIT_METADATA_MISSING');
        }

        const imageUrl = buildPortraitDeliveryUrl({
          owner,
          repo,
          commitSha,
          githubPath,
          delivery,
        });

        const verified = await verifyCommittedPortraitUrl(imageUrl, signal, fetchImpl, false);
        if (!verified.ok) {
          throw new GithubPortraitError('ASSET_UNREACHABLE');
        }

        return {
          commitSha,
          blobSha,
          githubPath,
          imageUrl,
          bytes: data.byteLength,
          reused: false,
        };
      } catch (err) {
        if (err instanceof GithubPortraitError) throw err;
        if (signal.aborted) throw new GithubPortraitError('TIMEOUT');

        const status = getHttpStatus(err);

        // Never retry credential, permission, or rate-limit errors endlessly
        if (status === 401) {
          throw new GithubPortraitError('GITHUB_AUTH_ERROR', 401);
        }
        if (isRateLimitError(status, err)) {
          throw new GithubPortraitError('GITHUB_RATE_LIMITED', status, getRetryAfterMs(err));
        }
        if (status === 403) {
          throw new GithubPortraitError('GITHUB_FORBIDDEN', 403);
        }

        // On 409/422 or uncertain network error, check if deterministic file already landed
        if (status === 409 || status === 422 || status === undefined || status >= 500) {
          try {
            const existing = await checkExistingPortrait(githubPath, signal);
            if (existing) {
              return existing;
            }
          } catch {
            // Fall through to conflict/retry decision below
          }
        }

        // Do not blindly retry non-existent 422 validation errors
        if (status === 422) {
          throw new GithubPortraitError('GITHUB_VALIDATION_ERROR', 422);
        }

        // 409 branch-head conflict from a concurrent commit for a different actor, or transient 5xx
        const retryable = status === 409 || (typeof status === 'number' && status >= 500);
        if (retryable && attempt + 1 < maxAttempts) {
          const jitterMs = 120 + Math.floor(Math.random() * 180) * (attempt + 1);
          await sleepAbortable(jitterMs, signal);
          continue;
        }

        throw new GithubPortraitError(
          status === 409 ? 'GITHUB_CONFLICT' : 'GITHUB_UPLOAD_FAILED',
          status
        );
      }
    }

    throw new GithubPortraitError('GITHUB_UPLOAD_FAILED');
  }

  return {
    checkExistingPortrait,
    commitNewPortrait,
  };
}
