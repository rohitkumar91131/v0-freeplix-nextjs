const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;

const portraitOwner =
  process.env.ACTOR_PORTRAITS_GITHUB_OWNER && OWNER_RE.test(process.env.ACTOR_PORTRAITS_GITHUB_OWNER.trim())
    ? process.env.ACTOR_PORTRAITS_GITHUB_OWNER.trim()
    : 'rohitkumar91131';

const portraitRepo =
  process.env.ACTOR_PORTRAITS_GITHUB_REPO &&
  REPO_RE.test(process.env.ACTOR_PORTRAITS_GITHUB_REPO.trim()) &&
  !process.env.ACTOR_PORTRAITS_GITHUB_REPO.includes('..')
    ? process.env.ACTOR_PORTRAITS_GITHUB_REPO.trim()
    : 'freeplix-actor-images';

const useJsDelivr =
  (process.env.ACTOR_PORTRAITS_DELIVERY || '').trim().toLowerCase() === 'jsdelivr';

/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  serverExternalPackages: [
    '@imgly/background-removal-node',
    'onnxruntime-node',
    'sharp',
  ],
  outputFileTracingIncludes: {
    '/person/*': [
      './node_modules/onnxruntime-node/bin/napi-v3/linux/x64/**',
      './node_modules/@img/sharp-libvips-linux-x64/lib/**',
    ],
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
      {
        protocol: 'https',
        hostname: 'image.tmdb.org',
        pathname: '/t/p/**',
      },
      {
        protocol: 'https',
        hostname: 'raw.githubusercontent.com',
        pathname: `/${portraitOwner}/${portraitRepo}/**`,
      },
      ...(useJsDelivr
        ? [
            {
              protocol: 'https',
              hostname: 'cdn.jsdelivr.net',
              pathname: `/gh/${portraitOwner}/${portraitRepo}@*/**`,
            },
          ]
        : []),
    ],
  },
};

export default nextConfig;
