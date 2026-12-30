import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import type { Octokit } from '@octokit/rest';
import {
  GithubPortraitError,
  createActorPortraitGithubClient,
} from '@/lib/actor-portrait/github';
import type { ActorPortraitConfig } from '@/lib/actor-portrait/config';
import { computePortraitSourceHash, buildGithubPortraitPath } from '@/lib/actor-portrait/identity';

const TEST_CONFIG: ActorPortraitConfig = {
  enabled: true,
  githubToken: 'ghp_unit_test_secret_token',
  githubOwner: 'rohitkumar91131',
  githubRepo: 'freeplix-actor-images',
  githubBranch: 'main',
  pipelineVersion: 'v1',
  ssrBudgetMs: 5000,
  maxJobs: 2,
  windowBudget: 20,
  windowMs: 600_000,
  model: 'small',
  delivery: 'raw',
};

async function makeValidWebpBuffer(): Promise<Buffer> {
  const rgba = Buffer.alloc(64 * 96 * 4);
  for (let y = 0; y < 96; y += 1) {
    for (let x = 0; x < 64; x += 1) {
      const idx = (y * 64 + x) * 4;
      rgba[idx] = 200;
      rgba[idx + 1] = 150;
      rgba[idx + 2] = 120;
      rgba[idx + 3] = x >= 16 && x < 48 && y >= 10 ? 255 : 0;
    }
  }
  return sharp(rgba, { raw: { width: 64, height: 96, channels: 4 } })
    .webp({ quality: 85, alphaQuality: 100 })
    .toBuffer();
}

describe('GitHub Contents API portrait client', () => {
  const sourceHash = computePortraitSourceHash('/actor.jpg', 'w500');
  const githubPath = buildGithubPortraitPath(42, 'v1', sourceHash);
  const commitSha = 'c'.repeat(40);
  const blobSha = 'b'.repeat(40);

  it('commits a valid WebP via Contents API and verifies asset reachability', async () => {
    const webp = await makeValidWebpBuffer();
    let createCalls = 0;
    let receivedContent = '';

    const mockOctokit = {
      rest: {
        repos: {
          createOrUpdateFileContents: async (params: { content: string; sha?: string }) => {
            createCalls += 1;
            receivedContent = params.content;
            assert.equal(params.sha, undefined, 'new immutable file must not pass sha');
            return {
              data: {
                commit: { sha: commitSha },
                content: { sha: blobSha },
              },
            };
          },
          getContent: async () => {
            throw Object.assign(new Error('Not Found'), { status: 404 });
          },
        },
      },
    } as unknown as Octokit;

    const client = createActorPortraitGithubClient(TEST_CONFIG, {
      octokit: mockOctokit,
      fetchImpl: async () => new Response(null, { status: 200 }),
    });

    const result = await client.commitNewPortrait({
      githubPath,
      data: webp,
      personId: 42,
      signal: new AbortController().signal,
    });

    assert.equal(createCalls, 1);
    assert.equal(receivedContent, webp.toString('base64'));
    assert.equal(result.commitSha, commitSha);
    assert.equal(result.blobSha, blobSha);
    assert.equal(
      result.imageUrl,
      `https://raw.githubusercontent.com/rohitkumar91131/freeplix-actor-images/${commitSha}/${githubPath}`
    );
  });

  it('retries 409 branch-head conflict from a different actor and succeeds cleanly', async () => {
    const webp = await makeValidWebpBuffer();
    let attempts = 0;

    const mockOctokit = {
      rest: {
        repos: {
          createOrUpdateFileContents: async () => {
            attempts += 1;
            if (attempts === 1) {
              throw Object.assign(new Error('Conflict'), { status: 409 });
            }
            return {
              data: {
                commit: { sha: commitSha },
                content: { sha: blobSha },
              },
            };
          },
          getContent: async () => {
            throw Object.assign(new Error('Not Found'), { status: 404 });
          },
        },
      },
    } as unknown as Octokit;

    const client = createActorPortraitGithubClient(TEST_CONFIG, {
      octokit: mockOctokit,
      fetchImpl: async () => new Response(null, { status: 200 }),
    });

    const res = await client.commitNewPortrait({
      githubPath,
      data: webp,
      personId: 42,
      signal: new AbortController().signal,
    });
    assert.equal(attempts, 2);
    assert.equal(res.commitSha, commitSha);
  });

  it('reconciles existing deterministic file on 422 without retrying blindly', async () => {
    const webp = await makeValidWebpBuffer();
    let createAttempts = 0;

    const mockOctokit = {
      rest: {
        repos: {
          createOrUpdateFileContents: async () => {
            createAttempts += 1;
            throw Object.assign(new Error('Invalid request: sha wasnt supplied'), { status: 422 });
          },
          getContent: async () => ({
            data: { type: 'file', sha: blobSha, size: webp.byteLength },
          }),
          listCommits: async () => ({
            data: [{ sha: commitSha }],
          }),
        },
      },
    } as unknown as Octokit;

    const client = createActorPortraitGithubClient(TEST_CONFIG, {
      octokit: mockOctokit,
      fetchImpl: async () =>
        new Response(new Uint8Array(webp), {
          status: 200,
          headers: { 'content-type': 'image/webp' },
        }),
    });

    const res = await client.commitNewPortrait({
      githubPath,
      data: webp,
      personId: 42,
      signal: new AbortController().signal,
    });
    assert.equal(createAttempts, 1);
    assert.equal(res.reused, true);
    assert.equal(res.commitSha, commitSha);
    assert.equal(res.width, 64);
    assert.equal(res.height, 96);
  });

  it('never retries 401 auth errors or 429 rate limits and respects Retry-After', async () => {
    const webp = await makeValidWebpBuffer();

    let authAttempts = 0;
    const authClient = createActorPortraitGithubClient(TEST_CONFIG, {
      octokit: {
        rest: {
          repos: {
            createOrUpdateFileContents: async () => {
              authAttempts += 1;
              throw Object.assign(new Error('Bad credentials'), { status: 401 });
            },
          },
        },
      } as unknown as Octokit,
    });

    await assert.rejects(
      () =>
        authClient.commitNewPortrait({
          githubPath,
          data: webp,
          personId: 42,
          signal: new AbortController().signal,
        }),
      (err: unknown) => err instanceof GithubPortraitError && err.code === 'GITHUB_AUTH_ERROR'
    );
    assert.equal(authAttempts, 1);

    let rateAttempts = 0;
    const rateClient = createActorPortraitGithubClient(TEST_CONFIG, {
      octokit: {
        rest: {
          repos: {
            createOrUpdateFileContents: async () => {
              rateAttempts += 1;
              throw Object.assign(new Error('API rate limit exceeded'), {
                status: 429,
                response: { headers: { 'retry-after': '120' } },
              });
            },
          },
        },
      } as unknown as Octokit,
    });

    await assert.rejects(
      () =>
        rateClient.commitNewPortrait({
          githubPath,
          data: webp,
          personId: 42,
          signal: new AbortController().signal,
        }),
      (err: unknown) =>
        err instanceof GithubPortraitError &&
        err.code === 'GITHUB_RATE_LIMITED' &&
        err.retryAfterMs === 120_000
    );
    assert.equal(rateAttempts, 1);
  });

  it('fails if committed asset URL cannot be fetched (asset fetch failure)', async () => {
    const webp = await makeValidWebpBuffer();
    const client = createActorPortraitGithubClient(TEST_CONFIG, {
      octokit: {
        rest: {
          repos: {
            createOrUpdateFileContents: async () => ({
              data: { commit: { sha: commitSha }, content: { sha: blobSha } },
            }),
          },
        },
      } as unknown as Octokit,
      fetchImpl: async () => new Response('Not Found', { status: 404 }),
    });

    await assert.rejects(
      () =>
        client.commitNewPortrait({
          githubPath,
          data: webp,
          personId: 42,
          signal: new AbortController().signal,
        }),
      (err: unknown) => err instanceof GithubPortraitError && err.code === 'ASSET_UNREACHABLE'
    );
  });
});
