import type { TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import type { UpcomingPlanItem, UpcomingVenue } from '@/lib/store';

export interface ReleaseCountdownInfo {
  status: 'released' | 'today' | 'tomorrow' | 'soon' | 'upcoming' | 'tba';
  daysDiff: number | null; // positive = days remaining, 0 = today, negative = days since release
  badgeLabel: string;
  formattedDate: string | null;
  isReleaseWeek: boolean; // releasing within next 7 days or released within last 7 days
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Parses an ISO date string (YYYY-MM-DD or full ISO) into local midnight timestamp
 * to avoid timezone off-by-one shifts.
 */
export function parseISODateLocal(dateStr?: string | null): Date | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return new Date(year, month - 1, day);
}

export function formatReleaseDateShort(dateStr?: string | null): string | null {
  const d = parseISODateLocal(dateStr);
  if (!d) return null;
  const now = new Date();
  const includeYear = d.getFullYear() !== now.getFullYear();
  return includeYear
    ? `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`
    : `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}`;
}

export function getReleaseCountdown(
  dateStr?: string | null,
  venue: UpcomingVenue = 'cinema'
): ReleaseCountdownInfo {
  const target = parseISODateLocal(dateStr);
  if (!target) {
    return {
      status: 'tba',
      daysDiff: null,
      badgeLabel: 'Date TBA',
      formattedDate: null,
      isReleaseWeek: false,
    };
  }

  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = target.getTime() - todayMidnight.getTime();
  const daysDiff = Math.round(diffMs / 86_400_000);
  const formattedDate = formatReleaseDateShort(dateStr);

  if (daysDiff < 0) {
    const outLabel = venue === 'cinema' ? 'Out in Theatres' : 'Streaming Now';
    return {
      status: 'released',
      daysDiff,
      badgeLabel: outLabel,
      formattedDate,
      isReleaseWeek: daysDiff >= -7,
    };
  }

  if (daysDiff === 0) {
    return {
      status: 'today',
      daysDiff: 0,
      badgeLabel: venue === 'cinema' ? 'In Theatres Today!' : 'Out Today!',
      formattedDate,
      isReleaseWeek: true,
    };
  }

  if (daysDiff === 1) {
    return {
      status: 'tomorrow',
      daysDiff: 1,
      badgeLabel: 'Tomorrow!',
      formattedDate,
      isReleaseWeek: true,
    };
  }

  if (daysDiff <= 7) {
    return {
      status: 'soon',
      daysDiff,
      badgeLabel: `In ${daysDiff} days`,
      formattedDate,
      isReleaseWeek: true,
    };
  }

  if (daysDiff < 60) {
    return {
      status: 'upcoming',
      daysDiff,
      badgeLabel: `In ${daysDiff} days`,
      formattedDate,
      isReleaseWeek: false,
    };
  }

  const months = Math.round(daysDiff / 30);
  return {
    status: 'upcoming',
    daysDiff,
    badgeLabel: months >= 12 ? `In ${(daysDiff / 365).toFixed(1)}y` : `In ~${months} mo`,
    formattedDate,
    isReleaseWeek: false,
  };
}

/**
 * Sorts upcoming plans:
 * 1) Today / Soon / Upcoming by nearest release date ascending
 * 2) Already released items (most recently released first)
 * 3) TBA items (most recently added first)
 */
export function sortUpcomingPlans<
  T extends { releaseDate?: string | null; addedAt?: number },
>(items: T[]): T[] {
  const now = new Date();
  const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  const bucketAndKey = (item: T): [number, number] => {
    const d = parseISODateLocal(item.releaseDate);
    if (!d) {
      return [2, -(item.addedAt ?? 0)];
    }
    const diff = d.getTime() - todayMs;
    if (diff >= 0) {
      // Upcoming or today: nearest first
      return [0, diff];
    }
    // Already released: recently released first (so -diff ascending)
    return [1, -diff];
  };

  return [...items].sort((a, b) => {
    const [aBucket, aKey] = bucketAndKey(a);
    const [bBucket, bKey] = bucketAndKey(b);
    if (aBucket !== bBucket) return aBucket - bBucket;
    if (aKey !== bKey) return aKey - bKey;
    return (b.addedAt ?? 0) - (a.addedAt ?? 0);
  });
}

/**
 * Extracts the best India (IN) theatrical/digital release date or falls back to
 * TMDB's primary release_date / next_episode_to_air / first_air_date.
 */
export function extractBestReleaseDate(
  item: TMDBMovie | TMDBTVShow,
  type: 'movie' | 'tv'
): string | null {
  if (type === 'movie' && 'release_dates' in item && item.release_dates?.results?.length) {
    const regions = item.release_dates.results;
    const inRegion = regions.find((r) => r.iso_3166_1 === 'IN');
    if (inRegion?.release_dates?.length) {
      // Prefer type 3 (Theatrical) or 2 (Theatrical limited) or 4 (Digital)
      const theatrical =
        inRegion.release_dates.find((d) => d.type === 3 && d.release_date) ||
        inRegion.release_dates.find((d) => d.type === 2 && d.release_date) ||
        inRegion.release_dates.find((d) => d.type === 4 && d.release_date) ||
        inRegion.release_dates.find((d) => d.release_date);
      if (theatrical?.release_date) {
        return theatrical.release_date.slice(0, 10);
      }
    }
  }

  if (type === 'tv') {
    const tv = item as TMDBTVShow;
    if (tv.next_episode_to_air?.air_date) {
      return tv.next_episode_to_air.air_date.slice(0, 10);
    }
    if (tv.first_air_date) {
      return tv.first_air_date.slice(0, 10);
    }
    return null;
  }

  const movie = item as TMDBMovie;
  return movie.release_date ? movie.release_date.slice(0, 10) : null;
}

/**
 * Suggests default venue (cinema vs ott) and platform name from TMDB metadata.
 */
export function inferReleaseVenueAndPlatform(
  item: TMDBMovie | TMDBTVShow,
  type: 'movie' | 'tv'
): { venue: UpcomingVenue; platform: string } {
  const providerRegions = item['watch/providers']?.results;
  const preferredRegion =
    providerRegions?.['IN'] || providerRegions?.['US'] || providerRegions?.['GB'];
  const firstFlatrate = preferredRegion?.flatrate?.[0]?.provider_name;

  if (type === 'tv') {
    const networkName =
      'networks' in item && item.networks?.length ? item.networks[0].name : undefined;
    return {
      venue: 'ott',
      platform: networkName || firstFlatrate || 'Netflix',
    };
  }

  // For movies, check if IN release_dates is strictly digital (type 4) with no theatrical release
  if ('release_dates' in item && item.release_dates?.results?.length) {
    const inRegion = item.release_dates.results.find((r) => r.iso_3166_1 === 'IN');
    if (inRegion?.release_dates?.length) {
      const hasTheatrical = inRegion.release_dates.some((d) => d.type === 3 || d.type === 2);
      const hasDigital = inRegion.release_dates.some((d) => d.type === 4);
      if (!hasTheatrical && hasDigital) {
        return {
          venue: 'ott',
          platform: firstFlatrate || 'OTT',
        };
      }
    }
  }

  return {
    venue: 'cinema',
    platform: firstFlatrate || '',
  };
}

/**
 * Determines whether a movie/show is unreleased or in production/upcoming.
 */
export function isTitleUpcoming(item: TMDBMovie | TMDBTVShow, type: 'movie' | 'tv'): boolean {
  const status = (item.status || '').toLowerCase();
  if (
    status === 'planned' ||
    status === 'in production' ||
    status === 'post production' ||
    status === 'rumored'
  ) {
    return true;
  }

  const bestDate = extractBestReleaseDate(item, type);
  const parsed = parseISODateLocal(bestDate);
  if (!parsed) return false;

  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return parsed.getTime() >= todayMidnight.getTime();
}

/**
 * Triggers a clean .ics calendar reminder download for an upcoming release.
 */
export function downloadReleaseCalendarReminder(
  item: Pick<UpcomingPlanItem, 'id' | 'type' | 'title' | 'venue' | 'platform' | 'releaseDate' | 'note'> & {
    season?: number;
    episode?: number;
    episodeName?: string;
  }
): void {
  const parsed = parseISODateLocal(item.releaseDate);
  if (!parsed || typeof window === 'undefined') return;

  const pad = (n: number) => String(n).padStart(2, '0');
  const startStr = `${parsed.getFullYear()}${pad(parsed.getMonth() + 1)}${pad(parsed.getDate())}`;
  const nextDay = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate() + 1);
  const endStr = `${nextDay.getFullYear()}${pad(nextDay.getMonth() + 1)}${pad(nextDay.getDate())}`;

  const venueLabel =
    item.venue === 'cinema'
      ? item.platform
        ? `Cinema (${item.platform})`
        : 'Cinema Hall'
      : item.platform || 'OTT';

  const epTag =
    item.season && item.episode ? ` S${item.season} E${item.episode}` : '';
  const summary = `${item.title}${epTag} — ${venueLabel} Release`;
  const description = [
    `Tracked on FreePlix (${venueLabel}).`,
    item.episodeName ? `Episode: ${item.episodeName}` : '',
    item.note ? `Note: ${item.note}` : '',
  ]
    .filter(Boolean)
    .join('\\n');

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FreePlix//Release Tracker//EN',
    'BEGIN:VEVENT',
    `UID:freeplix-${item.type}-${item.id}@freeplix`,
    `DTSTART;VALUE=DATE:${startStr}`,
    `DTEND;VALUE=DATE:${endStr}`,
    `SUMMARY:${summary.replace(/[\r\n,;]/g, ' ')}`,
    `DESCRIPTION:${description.replace(/[\r\n]/g, ' ')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-release.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
