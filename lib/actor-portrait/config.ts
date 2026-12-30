import 'server-only';
import {
  DEFAULT_ACTOR_PORTRAIT_PIPELINE_VERSION,
  type ActorPortraitDeliveryMode,
  type ActorPortraitModel,
} from './types';
import {
  isValidGithubBranch,
  isValidGithubOwner,
  isValidGithubRepo,
  isValidPipelineVersion,
} from './identity';

export interface ActorPortraitConfig {
  enabled: boolean;
  githubToken: string;
  githubOwner: string;
  githubRepo: string;
  githubBranch: string;
  pipelineVersion: string;
  ssrBudgetMs: number;
  maxJobs: number;
  windowBudget: number;
  windowMs: number;
  model: ActorPortraitModel;
  delivery: ActorPortraitDeliveryMode;
  modelPublicPath?: string;
}

const DEFAULT_SSR_BUDGET_MS = 8000;
const MIN_SSR_BUDGET_MS = 500;
const MAX_SSR_BUDGET_MS = 60000;

const DEFAULT_MAX_JOBS = 2;
const MIN_MAX_JOBS = 1;
const MAX_MAX_JOBS = 10;

const DEFAULT_WINDOW_BUDGET = 30;
const DEFAULT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

function parseBooleanFlag(raw: string | undefined): boolean {
  if (!raw) return false;
  const normalized = raw.trim().toLowerCase();
  return normalized === 'true' || normalized === '1';
}

function parseBoundedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function parseModel(raw: string | undefined): ActorPortraitModel {
  const normalized = raw?.trim().toLowerCase();
  if (normalized === 'small') return 'small';
  return 'medium';
}

function parseDelivery(raw: string | undefined): ActorPortraitDeliveryMode {
  const normalized = raw?.trim().toLowerCase();
  if (normalized === 'jsdelivr') return 'jsdelivr';
  return 'raw';
}

/**
 * Loads server-only configuration for the transparent actor portrait pipeline.
 * Defaults safely to disabled (`enabled: false`).
 */
export function loadActorPortraitConfig(
  env: Record<string, string | undefined> = process.env
): ActorPortraitConfig {
  const rawPipeline = env.ACTOR_PORTRAITS_PIPELINE_VERSION?.trim();
  const pipelineVersion =
    rawPipeline && isValidPipelineVersion(rawPipeline)
      ? rawPipeline
      : DEFAULT_ACTOR_PORTRAIT_PIPELINE_VERSION;

  const rawPublicPath = env.ACTOR_PORTRAITS_MODEL_PUBLIC_PATH?.trim();

  return {
    enabled: parseBooleanFlag(env.ACTOR_PORTRAITS_ENABLED),
    githubToken: env.ACTOR_PORTRAITS_GITHUB_TOKEN?.trim() || '',
    githubOwner: env.ACTOR_PORTRAITS_GITHUB_OWNER?.trim() || '',
    githubRepo: env.ACTOR_PORTRAITS_GITHUB_REPO?.trim() || '',
    githubBranch: env.ACTOR_PORTRAITS_GITHUB_BRANCH?.trim() || 'main',
    pipelineVersion,
    ssrBudgetMs: parseBoundedInt(
      env.ACTOR_PORTRAITS_SSR_BUDGET_MS,
      DEFAULT_SSR_BUDGET_MS,
      MIN_SSR_BUDGET_MS,
      MAX_SSR_BUDGET_MS
    ),
    maxJobs: parseBoundedInt(
      env.ACTOR_PORTRAITS_MAX_JOBS,
      DEFAULT_MAX_JOBS,
      MIN_MAX_JOBS,
      MAX_MAX_JOBS
    ),
    windowBudget: parseBoundedInt(
      env.ACTOR_PORTRAITS_WINDOW_BUDGET,
      DEFAULT_WINDOW_BUDGET,
      1,
      500
    ),
    windowMs: parseBoundedInt(
      env.ACTOR_PORTRAITS_WINDOW_MS,
      DEFAULT_WINDOW_MS,
      60_000,
      24 * 60 * 60 * 1000
    ),
    model: parseModel(env.ACTOR_PORTRAITS_MODEL),
    delivery: parseDelivery(env.ACTOR_PORTRAITS_DELIVERY),
    modelPublicPath: rawPublicPath || undefined,
  };
}

/**
 * Checks whether the pipeline has valid credentials and repository settings to run.
 * Note: Callers should also require MongoDB availability (fail closed on lock DB outage).
 */
export function isActorPortraitConfigReady(config: ActorPortraitConfig): boolean {
  if (!config.enabled) return false;
  if (!config.githubToken) return false;
  if (!isValidGithubOwner(config.githubOwner)) return false;
  if (!isValidGithubRepo(config.githubRepo)) return false;
  if (!isValidGithubBranch(config.githubBranch)) return false;
  if (!isValidPipelineVersion(config.pipelineVersion)) return false;
  return true;
}
