const DEFAULT_VIDKING_ORIGIN = 'https://www.vidking.net';
const DEFAULT_VEGAPLAY_ORIGIN = 'https://vegaplay.im';

function normalizeHttpsOrigin(raw) {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function buildPlayerFrameSrcCsp() {
  const origins = new Set(["'self'", DEFAULT_VIDKING_ORIGIN]);

  if (process.env.VEGAPLAY_EMBED_ENABLED === 'true') {
    const vegaplayOrigin =
      normalizeHttpsOrigin(process.env.VEGAPLAY_ORIGIN) || DEFAULT_VEGAPLAY_ORIGIN;
    origins.add(vegaplayOrigin);
  }

  const extra = process.env.PLAYER_ALLOWED_ORIGINS;
  if (extra) {
    for (const candidate of extra.split(',')) {
      const normalized = normalizeHttpsOrigin(candidate);
      if (normalized) origins.add(normalized);
    }
  }

  return `frame-src ${Array.from(origins).join(' ')}`;
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/player/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: buildPlayerFrameSrcCsp(),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
