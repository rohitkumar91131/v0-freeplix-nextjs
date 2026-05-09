import Link from 'next/link';
import { Shield, Server, Database, Cpu, ExternalLink, AlertTriangle, Info, Cloud, Lock, Sparkles, Search, List, Star, History, CheckCircle } from 'lucide-react';

export const metadata = {
  title: 'Legal Disclaimer — FreePlix',
  description: 'Legal disclaimer and technology transparency notice for FreePlix.',
};

export default function DisclaimerPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="container mx-auto px-4 py-8 sm:py-12 max-w-4xl">

        {/* Header */}
        <div className="mb-10 text-center">
          <div className="flex justify-center mb-4">
            <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-full p-4">
              <Shield className="w-8 h-8 sm:w-10 sm:h-10 text-yellow-400" />
            </div>
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-3">Legal Disclaimer</h1>
          <p className="text-muted-foreground text-base sm:text-lg max-w-2xl mx-auto">
            FreePlix is a <strong>technology wrapper</strong> — not a content provider, host, or distributor.
            This page explains exactly what this application does and does not do.
          </p>
          <p className="text-xs text-muted-foreground mt-3">Last updated: May 2026</p>
        </div>

        {/* Important notice banner */}
        <div className="border border-yellow-500/40 bg-yellow-500/10 rounded-xl p-4 sm:p-5 mb-10 flex gap-3 sm:gap-4">
          <AlertTriangle className="w-5 h-5 sm:w-6 sm:h-6 text-yellow-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-yellow-300 mb-1">Important Notice</p>
            <p className="text-sm text-muted-foreground">
              FreePlix does <strong>not</strong> own, host, upload, cache, store, or distribute any movies,
              TV shows, or any other copyrighted media content. All media metadata, images, and ratings are
              fetched in real-time from third-party public APIs. All playback is handled entirely by
              third-party embed services outside of this application&apos;s control.
            </p>
          </div>
        </div>

        {/* Section: What FreePlix is */}
        <Section icon={<Info className="w-5 h-5 text-blue-400" />} title="What FreePlix Is">
          <p>
            FreePlix is a <strong>front-end web application</strong> built with Next.js that acts as an
            interface — a &quot;wrapper&quot; — aggregating publicly available third-party APIs and embed services
            into a unified user experience. Think of it the same way a web browser renders content that
            lives on other servers: FreePlix merely displays data and embeds that are hosted and served
            by external platforms.
          </p>
          <ul className="list-disc list-inside mt-4 space-y-2 text-muted-foreground">
            <li>It does <strong>not</strong> upload or store any video, audio, subtitle, or image files.</li>
            <li>It does <strong>not</strong> operate any streaming servers or CDN infrastructure.</li>
            <li>It does <strong>not</strong> scrape or mirror copyrighted content.</li>
            <li>It does <strong>not</strong> monetise, sell, or redistribute third-party content.</li>
            <li>All content visible through this application originates from and is served by the respective third-party platforms.</li>
          </ul>
        </Section>

        {/* Section: App Features */}
        <Section icon={<Sparkles className="w-5 h-5 text-indigo-400" />} title="App Features & Their Purpose">
          <p className="text-muted-foreground mb-4">
            FreePlix provides a set of user-facing features built entirely with standard web technologies.
            None of these features involve hosting, caching, or distributing any copyrighted media.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <FeatureCard icon={<Search className="w-4 h-4 text-blue-400" />} name="Search">
              Full-text search across movies and TV shows using the TMDB API. No content is stored locally — results are fetched live from TMDB on every query.
            </FeatureCard>
            <FeatureCard icon={<Star className="w-4 h-4 text-yellow-400" />} name="Favorites">
              Users can save titles to a personal favorites list. This list is stored only in the user&apos;s browser (localStorage) or synced to their own MongoDB account — never on developer-controlled servers.
            </FeatureCard>
            <FeatureCard icon={<List className="w-4 h-4 text-purple-400" />} name="Watchlist">
              A &quot;watch later&quot; list stored in the user&apos;s browser or their MongoDB account. Contains only TMDB IDs and titles — no media files.
            </FeatureCard>
            <FeatureCard icon={<History className="w-4 h-4 text-blue-400" />} name="Watch History">
              Automatically tracks which titles a user has navigated to the player for. Stored locally in the user&apos;s browser or their MongoDB account.
            </FeatureCard>
            <FeatureCard icon={<CheckCircle className="w-4 h-4 text-green-400" />} name="Already Watched">
              Allows users to manually mark titles they have already seen. Used exclusively to power the AI recommendation engine. Contains only TMDB IDs and titles.
            </FeatureCard>
            <FeatureCard icon={<Sparkles className="w-4 h-4 text-pink-400" />} name="AI Recommendations">
              Sends a list of title names (not any media files) to the Groq LLM API to receive personalised suggestions. No personal identifiable information is transmitted.
            </FeatureCard>
          </div>
        </Section>

        {/* Section: Technologies Used */}
        <Section icon={<Cpu className="w-5 h-5 text-purple-400" />} title="Technologies & Third-Party Services Used">
          <p className="text-muted-foreground mb-6">
            FreePlix is built entirely on top of the following publicly available technologies and services.
            The developer of FreePlix has no control over the content, availability, or policies of these
            third-party services.
          </p>

          <div className="grid gap-5">
            <TechCard
              icon={<Database className="w-5 h-5 text-teal-400" />}
              name="The Movie Database (TMDB)"
              url="https://www.themoviedb.org"
              description="TMDB is a free, publicly available API that provides movie and TV show metadata — titles, descriptions, posters, cast, ratings, and release dates. FreePlix uses the TMDB API under its official terms of service. No video content is served by TMDB or cached by FreePlix."
              license="TMDB API Terms of Service"
              licenseUrl="https://www.themoviedb.org/terms-of-use"
            />

            <TechCard
              icon={<Server className="w-5 h-5 text-orange-400" />}
              name="Third-Party Video Embed Players"
              url="#"
              description="When a user clicks 'Watch', FreePlix embeds a third-party video player (e.g., VidKing or similar public embed services) inside an <iframe>. These players are operated by independent third parties. FreePlix has no affiliation with, control over, or responsibility for the content those players deliver. The embed URLs are constructed using publicly known TMDB IDs — no proprietary data is used."
              license="Users interact with these embeds subject to each service's own terms"
            />

            <TechCard
              icon={<Cpu className="w-5 h-5 text-green-400" />}
              name="Groq AI (LLM API)"
              url="https://groq.com"
              description="FreePlix uses the Groq API — which provides access to large language models such as LLaMA — to generate personalised movie and TV show recommendations based on the user's locally stored watch history and favourites. No personal data is transmitted beyond the titles of media the user has watched. Groq processes this as a text prompt and returns suggested titles only."
              license="Groq Terms of Service"
              licenseUrl="https://groq.com/terms-of-service"
            />

            <TechCard
              icon={<Cloud className="w-5 h-5 text-sky-400" />}
              name="MongoDB Atlas (Cloud Sync)"
              url="https://www.mongodb.com/atlas"
              description="When a user signs in with Google, their favorites, watchlist, watch history, and 'already watched' data can optionally sync to MongoDB Atlas so it is accessible across devices. Only non-media data (TMDB IDs, titles, timestamps) is stored. The MongoDB cluster is the user's own data store — the developer has no access to individual user records. No media files or streams are stored."
              license="MongoDB Atlas Terms of Service"
              licenseUrl="https://www.mongodb.com/legal/terms-of-service"
            />

            <TechCard
              icon={<Lock className="w-5 h-5 text-emerald-400" />}
              name="NextAuth.js / Google OAuth"
              url="https://next-auth.js.org"
              description="FreePlix uses NextAuth.js to offer optional Google Sign-In. Authentication is handled entirely by Google's OAuth 2.0 infrastructure. The developer of FreePlix does not store passwords. The only data retained from Google is the user's display name, email address, and profile picture URL — used solely to personalise the UI."
              license="NextAuth.js MIT License / Google API Terms"
              licenseUrl="https://github.com/nextauthjs/next-auth/blob/main/LICENSE"
            />

            <TechCard
              icon={<Cpu className="w-5 h-5 text-blue-400" />}
              name="Next.js (React Framework)"
              url="https://nextjs.org"
              description="FreePlix is built with Next.js, an open-source React framework by Vercel. It provides the routing, rendering, and API route infrastructure. All source code is standard web application code — it contains no copyrighted media files."
              license="MIT License"
              licenseUrl="https://github.com/vercel/next.js/blob/canary/license.md"
            />

            <TechCard
              icon={<Database className="w-5 h-5 text-pink-400" />}
              name="Browser LocalStorage / Cookies"
              url="#"
              description="When not signed in, user preferences, watch history, favourites, watchlist, and season/episode progress are stored exclusively in the user's own browser (localStorage and cookies). No user data is sent to or stored on any server operated by the developer of FreePlix. All data remains local to the user's device."
              license="No external data transfer involved"
            />
          </div>
        </Section>

        {/* Section: Developer Liability */}
        <Section icon={<Shield className="w-5 h-5 text-red-400" />} title="Developer Liability & DMCA">
          <p>
            The developer of FreePlix is an individual software developer building and demonstrating
            front-end web application techniques. The developer:
          </p>
          <ul className="list-disc list-inside mt-4 space-y-2 text-muted-foreground">
            <li>Does <strong>not</strong> control, operate, or have any affiliation with the embed services
              whose players appear inside the application.</li>
            <li>Does <strong>not</strong> profit from or commercialise any third-party copyrighted content.</li>
            <li>Does <strong>not</strong> host, cache, store, or re-serve any video or audio streams.</li>
            <li>Is <strong>not responsible</strong> for the content, availability, or legality of content
              served by third-party embed players.</li>
            <li>Does <strong>not</strong> store any personal data beyond what is necessary to provide the authentication and cloud-sync features described above.</li>
            <li>Is <strong>not responsible</strong> for the search results, recommendations, or metadata provided by TMDB or Groq APIs.</li>
          </ul>

          <div className="mt-6 bg-red-500/10 border border-red-500/30 rounded-lg p-4">
            <p className="font-semibold text-red-300 mb-2">DMCA / Copyright Takedown</p>
            <p className="text-sm text-muted-foreground">
              If you believe content accessible through a third-party embed player infringes your copyright,
              please direct your takedown request <strong>to the operator of that embed service</strong>,
              not to this developer. This application does not serve, store, or control that content and
              therefore has no ability to remove it. The developer of FreePlix is not the correct party to
              contact for DMCA notices regarding streamed media.
            </p>
          </div>
        </Section>

        {/* Section: User Responsibility */}
        <Section icon={<AlertTriangle className="w-5 h-5 text-yellow-400" />} title="User Responsibility">
          <p>
            By using FreePlix, users acknowledge and agree that:
          </p>
          <ul className="list-disc list-inside mt-4 space-y-2 text-muted-foreground">
            <li>They are responsible for ensuring their use of third-party embed services complies with
              the laws of their jurisdiction.</li>
            <li>The availability of specific content through embed players may vary by country and is
              entirely outside the developer&apos;s control.</li>
            <li>The application is provided <strong>&quot;as is&quot;</strong> without any warranty of availability,
              legality, or fitness for any particular purpose.</li>
            <li>The developer makes no guarantees about the uptime or continued operation of any
              third-party service integrated into this application.</li>
            <li>By signing in with Google, they consent to their name, email, and profile picture being stored for the sole purpose of enabling cloud sync of their personal watch data.</li>
          </ul>
        </Section>

        {/* Back link */}
        <div className="text-center mt-12">
          <Link href="/" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
            ← Back to FreePlix
          </Link>
        </div>

      </div>
    </div>
  );
}

/* ── Helpers ─────────────────────────────────────────────────────────────── */

function Section({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-10">
      <div className="flex items-center gap-3 mb-4 pb-3 border-b border-border">
        {icon}
        <h2 className="text-lg sm:text-xl font-semibold">{title}</h2>
      </div>
      <div className="text-muted-foreground leading-relaxed space-y-3">{children}</div>
    </section>
  );
}

function FeatureCard({
  icon,
  name,
  children,
}: {
  icon: React.ReactNode;
  name: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 flex gap-3">
      <div className="mt-0.5 shrink-0">{icon}</div>
      <div>
        <p className="font-semibold text-foreground text-sm mb-1">{name}</p>
        <p className="text-xs text-muted-foreground leading-relaxed">{children}</p>
      </div>
    </div>
  );
}

function TechCard({
  icon,
  name,
  url,
  description,
  license,
  licenseUrl,
}: {
  icon: React.ReactNode;
  name: string;
  url: string;
  description: string;
  license: string;
  licenseUrl?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-start gap-3 mb-3">
        <div className="mt-0.5">{icon}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-semibold text-foreground">{name}</h3>
            {url !== '#' && (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                Official site
              </a>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{description}</p>
          <div className="mt-3 flex items-center gap-1 text-xs text-muted-foreground/70">
            <span>📄</span>
            {licenseUrl ? (
              <a
                href={licenseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-muted-foreground transition-colors underline underline-offset-2"
              >
                {license}
              </a>
            ) : (
              <span>{license}</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
