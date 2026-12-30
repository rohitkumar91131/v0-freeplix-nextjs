import React from 'react';

export interface IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  strokeWidth?: number | string;
}

interface RenderContext {
  fill: string;
  color: string;
  strokeWidth: number | string;
  isSolid: boolean;
  /** Subtle duotone tint props for inner icon bodies when not explicitly solid-filled */
  tint: {
    fill: string;
    fillOpacity: number;
    stroke: 'none';
  };
}

function createIcon(
  displayName: string,
  renderPaths: (ctx: RenderContext) => React.ReactNode
) {
  const IconComponent = React.forwardRef<SVGSVGElement, IconProps>(
    (
      {
        size,
        color = 'currentColor',
        strokeWidth = 1.75,
        fill = 'none',
        className,
        width,
        height,
        ...rest
      },
      ref
    ) => {
      const isSolid = fill !== 'none' && fill !== 'transparent';
      const tint = {
        fill: color,
        fillOpacity: isSolid ? 0 : 0.16,
        stroke: 'none' as const,
      };

      return (
        <svg
          ref={ref}
          xmlns="http://www.w3.org/2000/svg"
          width={width ?? size ?? 24}
          height={height ?? size ?? 24}
          viewBox="0 0 24 24"
          fill={fill}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
          {...rest}
        >
          {renderPaths({ fill, color, strokeWidth, isSolid, tint })}
        </svg>
      );
    }
  );
  IconComponent.displayName = displayName;
  return IconComponent;
}

// ── Navigation, Menu & Arrows ──────────────────────────────────────────────

export const Menu = createIcon('Menu', () => (
  <>
    <path d="M4 7h16" />
    <path d="M4 12h12" />
    <path d="M4 17h16" />
  </>
));

export const Home = createIcon('Home', ({ tint }) => (
  <>
    <path
      d="M4.5 10.6L11.1 4.9a1.4 1.4 0 0 1 1.8 0l6.6 5.7a1.5 1.5 0 0 1 .5 1.13V18.5A2.5 2.5 0 0 1 17.5 21h-11A2.5 2.5 0 0 1 4 18.5v-6.77c0-.43.19-.84.5-1.13Z"
      {...tint}
    />
    <path d="M4.5 10.6L11.1 4.9a1.4 1.4 0 0 1 1.8 0l6.6 5.7a1.5 1.5 0 0 1 .5 1.13V18.5A2.5 2.5 0 0 1 17.5 21h-11A2.5 2.5 0 0 1 4 18.5v-6.77c0-.43.19-.84.5-1.13Z" />
    <path d="M9.5 21v-5.2a1.3 1.3 0 0 1 1.3-1.3h2.4a1.3 1.3 0 0 1 1.3 1.3V21" />
  </>
));

export const Settings = createIcon('Settings', ({ tint }) => (
  <>
    <circle cx="12" cy="12" r="3.2" {...tint} />
    <path d="M10.4 3.4a1.65 1.65 0 0 1 3.2 0l.25 1.15a1.5 1.5 0 0 0 2.08 1.04l1.06-.48a1.65 1.65 0 0 1 2.26 2.26l-.48 1.06a1.5 1.5 0 0 0 1.04 2.08l1.15.25a1.65 1.65 0 0 1 0 3.2l-1.15.25a1.5 1.5 0 0 0-1.04 2.08l.48 1.06a1.65 1.65 0 0 1-2.26 2.26l-1.06-.48a1.5 1.5 0 0 0-2.08 1.04l-.25 1.15a1.65 1.65 0 0 1-3.2 0l-.25-1.15a1.5 1.5 0 0 0-2.08-1.04l-1.06.48a1.65 1.65 0 0 1-2.26-2.26l.48-1.06a1.5 1.5 0 0 0-1.04-2.08l-1.15-.25a1.65 1.65 0 0 1 0-3.2l1.15-.25a1.5 1.5 0 0 0 1.04-2.08l-.48-1.06a1.65 1.65 0 0 1 2.26-2.26l1.06.48a1.5 1.5 0 0 0 2.08-1.04l.25-1.15Z" />
    <circle cx="12" cy="12" r="3.2" />
  </>
));

export const ArrowLeft = createIcon('ArrowLeft', () => (
  <>
    <path d="M19.5 12h-15" />
    <path d="M10.5 6L4.5 12l6 6" />
  </>
));

export const ArrowRight = createIcon('ArrowRight', () => (
  <>
    <path d="M4.5 12h15" />
    <path d="M13.5 6l6 6-6 6" />
  </>
));

export const ArrowUp = createIcon('ArrowUp', () => (
  <>
    <path d="M12 19.5v-15" />
    <path d="M6 10.5l6-6 6 6" />
  </>
));

export const ChevronLeft = createIcon('ChevronLeft', () => (
  <path d="M14.75 6.25L9 12l5.75 5.75" />
));
export const ChevronLeftIcon = ChevronLeft;

export const ChevronRight = createIcon('ChevronRight', () => (
  <path d="M9.25 6.25L15 12l-5.75 5.75" />
));
export const ChevronRightIcon = ChevronRight;

export const ChevronDown = createIcon('ChevronDown', () => (
  <path d="M6.25 9.25L12 15l5.75-5.75" />
));
export const ChevronDownIcon = ChevronDown;

export const ChevronUp = createIcon('ChevronUp', () => (
  <path d="M17.75 14.75L12 9l-5.75 5.75" />
));
export const ChevronUpIcon = ChevronUp;

export const ExternalLink = createIcon('ExternalLink', ({ tint }) => (
  <>
    <rect x="3.5" y="6.5" width="14" height="14" rx="3" {...tint} />
    <path d="M14.5 3.5h6v6" />
    <path d="M11 13l9.5-9.5" />
    <path d="M17.5 13.5v4.2A2.8 2.8 0 0 1 14.7 20.5H6.3a2.8 2.8 0 0 1-2.8-2.8V9.3A2.8 2.8 0 0 1 6.3 6.5h4.2" />
  </>
));

export const PanelLeftIcon = createIcon('PanelLeftIcon', ({ tint }) => (
  <>
    <path d="M6 3.5h3v17H6a2.5 2.5 0 0 1-2.5-2.5V6A2.5 2.5 0 0 1 6 3.5Z" {...tint} />
    <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
    <path d="M9 3.5v17" />
  </>
));

// ── Media, Cinema & Galleries ──────────────────────────────────────────────

export const Film = createIcon('Film', ({ tint }) => (
  <>
    <rect x="2.75" y="4" width="18.5" height="16" rx="3.2" {...tint} />
    <rect x="2.75" y="4" width="18.5" height="16" rx="3.2" />
    <path d="M7.25 4v16" />
    <path d="M16.75 4v16" />
    <path d="M2.75 9h4.5M2.75 15h4.5M16.75 9h4.5M16.75 15h4.5" />
    <path d="M10.75 9.85l3.1 1.75a.45.45 0 0 1 0 .8l-3.1 1.75a.45.45 0 0 1-.68-.4v-3.5a.45.45 0 0 1 .68-.4Z" fill="currentColor" stroke="none" />
  </>
));

export const Tv = createIcon('Tv', ({ tint }) => (
  <>
    <rect x="2.5" y="4.5" width="19" height="13" rx="3.2" {...tint} />
    <rect x="2.5" y="4.5" width="19" height="13" rx="3.2" />
    <path d="M8.5 20.5h7" />
    <path d="M12 17.5v3" />
    <path d="M6.2 8.2h2.4" strokeOpacity="0.65" />
  </>
));

export const Clapperboard = createIcon('Clapperboard', ({ tint }) => (
  <>
    <path d="M3 10h18v7.5A3 3 0 0 1 18 20.5H6a3 3 0 0 1-3-3V10Z" {...tint} />
    <path d="M3 10h18v7.5A3 3 0 0 1 18 20.5H6a3 3 0 0 1-3-3V10Z" />
    <path d="M3 10V7.3a2.6 2.6 0 0 1 2.02-2.54l12.8-2.9a1.8 1.8 0 0 1 2.15 1.36L20.7 6.5 3 10Z" />
    <path d="M7.6 4.4l2.2 4.8" />
    <path d="M13.3 3.1l2.2 4.8" />
  </>
));

export const Play = createIcon('Play', ({ tint, fill }) => (
  <>
    <path
      d="M7.8 5.25c-1.15-.68-2.55.15-2.55 1.48v10.54c0 1.33 1.4 2.16 2.55 1.48l9.85-5.27c1.12-.66 1.12-2.3 0-2.96L7.8 5.25Z"
      {...tint}
    />
    <path
      d="M7.8 5.25c-1.15-.68-2.55.15-2.55 1.48v10.54c0 1.33 1.4 2.16 2.55 1.48l9.85-5.27c1.12-.66 1.12-2.3 0-2.96L7.8 5.25Z"
      fill={fill}
    />
  </>
));

export const Video = createIcon('Video', ({ tint }) => (
  <>
    <rect x="2.5" y="6" width="13.5" height="12" rx="3.2" {...tint} />
    <rect x="2.5" y="6" width="13.5" height="12" rx="3.2" />
    <path d="M16 10.3l4.15-2.48a1 1 0 0 1 1.52.86v6.64a1 1 0 0 1-1.52.86L16 13.7" />
  </>
));

export const Radio = createIcon('Radio', ({ color }) => (
  <>
    <circle cx="12" cy="12" r="2.2" fill={color} stroke="none" />
    <circle cx="12" cy="12" r="4.5" fill={color} fillOpacity="0.16" stroke="none" />
    <path d="M15.9 8.1a5.5 5.5 0 0 1 0 7.8" />
    <path d="M8.1 15.9a5.5 5.5 0 0 1 0-7.8" />
    <path d="M18.9 5.1a9.75 9.75 0 0 1 0 13.8" />
    <path d="M5.1 18.9a9.75 9.75 0 0 1 0-13.8" />
  </>
));

export const Popcorn = createIcon('Popcorn', ({ tint }) => (
  <>
    <path d="M5.2 8.5h13.6l-1.55 11.4a2 2 0 0 1-1.98 1.73H8.73a2 2 0 0 1-1.98-1.73L5.2 8.5Z" {...tint} />
    <path d="M17.8 8.5a2.1 2.1 0 0 0 .3-4.18 2.4 2.4 0 0 0-3.6-1.66 2.65 2.65 0 0 0-5 0A2.4 2.4 0 0 0 5.9 4.32a2.1 2.1 0 0 0 .3 4.18" />
    <path d="M5.2 8.5h13.6l-1.55 11.4a2 2 0 0 1-1.98 1.73H8.73a2 2 0 0 1-1.98-1.73L5.2 8.5Z" />
    <path d="M9.6 8.5l.65 13.1" />
    <path d="M14.4 8.5l-.65 13.1" />
  </>
));

export const ImageIcon = createIcon('ImageIcon', ({ tint, color }) => (
  <>
    <rect x="3" y="3.5" width="18" height="17" rx="3.2" {...tint} />
    <rect x="3" y="3.5" width="18" height="17" rx="3.2" />
    <circle cx="8.6" cy="8.8" r="1.5" fill={color} stroke="none" />
    <path d="M21 15.6l-4.2-4.2a1.6 1.6 0 0 0-2.26 0L6.8 19.1" />
  </>
));

export const Images = createIcon('Images', ({ tint, color }) => (
  <>
    <rect x="6.5" y="3.2" width="14.5" height="13" rx="2.8" {...tint} />
    <rect x="6.5" y="3.2" width="14.5" height="13" rx="2.8" />
    <circle cx="11" cy="7.6" r="1.2" fill={color} stroke="none" />
    <path d="M21 12.6l-3.4-3.4a1.4 1.4 0 0 0-1.98 0L10 14.8" />
    <path d="M3.2 8.2v9.6a3 3 0 0 0 3 3h10.6" />
  </>
));

export const Layers = createIcon('Layers', ({ tint }) => (
  <>
    <path d="M11.35 3.1a1.4 1.4 0 0 1 1.3 0l8.1 4.2a.75.75 0 0 1 0 1.34l-8.1 4.2a1.4 1.4 0 0 1-1.3 0l-8.1-4.2a.75.75 0 0 1 0-1.34l8.1-4.2Z" {...tint} />
    <path d="M11.35 3.1a1.4 1.4 0 0 1 1.3 0l8.1 4.2a.75.75 0 0 1 0 1.34l-8.1 4.2a1.4 1.4 0 0 1-1.3 0l-8.1-4.2a.75.75 0 0 1 0-1.34l8.1-4.2Z" />
    <path d="M3.2 12.6l8.15 4.25a1.4 1.4 0 0 0 1.3 0l8.15-4.25" />
    <path d="M3.2 16.9l8.15 4.25a1.4 1.4 0 0 0 1.3 0l8.15-4.25" />
  </>
));

// ── User Actions & Lists ───────────────────────────────────────────────────

export const Heart = createIcon('Heart', ({ tint, fill }) => (
  <>
    <path
      d="M12 20.4c-.35 0-.7-.13-.98-.37-2.2-1.9-7.77-6.1-7.77-10.63A5.15 5.15 0 0 1 8.4 4.25c1.55 0 2.9.76 3.6 1.98a4.2 4.2 0 0 1 3.6-1.98 5.15 5.15 0 0 1 5.15 5.15c0 4.53-5.57 8.73-7.77 10.63-.28.24-.63.37-.98.37Z"
      {...tint}
    />
    <path
      d="M12 20.4c-.35 0-.7-.13-.98-.37-2.2-1.9-7.77-6.1-7.77-10.63A5.15 5.15 0 0 1 8.4 4.25c1.55 0 2.9.76 3.6 1.98a4.2 4.2 0 0 1 3.6-1.98 5.15 5.15 0 0 1 5.15 5.15c0 4.53-5.57 8.73-7.77 10.63-.28.24-.63.37-.98.37Z"
      fill={fill}
    />
  </>
));

export const Bookmark = createIcon('Bookmark', ({ tint, fill }) => (
  <>
    <path
      d="M18.75 19.9c0 .84-.93 1.34-1.63.88L12 17.4l-5.12 3.38c-.7.46-1.63-.04-1.63-.88V6.1A2.85 2.85 0 0 1 8.1 3.25h7.8a2.85 2.85 0 0 1 2.85 2.85v13.8Z"
      {...tint}
    />
    <path
      d="M18.75 19.9c0 .84-.93 1.34-1.63.88L12 17.4l-5.12 3.38c-.7.46-1.63-.04-1.63-.88V6.1A2.85 2.85 0 0 1 8.1 3.25h7.8a2.85 2.85 0 0 1 2.85 2.85v13.8Z"
      fill={fill}
    />
  </>
));

export const CheckCircle = createIcon('CheckCircle', ({ tint, fill, isSolid }) => (
  <>
    <circle cx="12" cy="12" r="9.25" {...tint} />
    <circle cx="12" cy="12" r="9.25" fill={fill} />
    <path
      d="M8.5 12.25l2.35 2.35 4.85-5.1"
      fill="none"
      stroke={isSolid ? '#09090b' : 'currentColor'}
      strokeWidth={isSolid ? 2.15 : undefined}
    />
  </>
));

export const CheckIcon = createIcon('CheckIcon', () => (
  <path d="M5 12.5l4.4 4.5L19 7" />
));

export const Trash2 = createIcon('Trash2', ({ tint }) => (
  <>
    <path d="M6.2 6.8h11.6l-.78 11.7a2.4 2.4 0 0 1-2.4 2.25H9.38a2.4 2.4 0 0 1-2.4-2.25L6.2 6.8Z" {...tint} />
    <path d="M4 6.8h16" />
    <path d="M9 6.8V5a1.8 1.8 0 0 1 1.8-1.8h2.4A1.8 1.8 0 0 1 15 5v1.8" />
    <path d="M6.2 6.8l.78 11.7a2.4 2.4 0 0 0 2.4 2.25h5.24a2.4 2.4 0 0 0 2.4-2.25l.78-11.7" />
    <path d="M10.2 11v5.5" />
    <path d="M13.8 11v5.5" />
  </>
));

export const Plus = createIcon('Plus', () => (
  <>
    <path d="M12 5.25v13.5" />
    <path d="M5.25 12h13.5" />
  </>
));

export const MinusIcon = createIcon('MinusIcon', () => (
  <path d="M5.25 12h13.5" />
));

export const X = createIcon('X', () => (
  <>
    <path d="M17.5 6.5l-11 11" />
    <path d="M6.5 6.5l11 11" />
  </>
));
export const XIcon = X;

export const Search = createIcon('Search', ({ tint }) => (
  <>
    <circle cx="10.8" cy="10.8" r="7.1" {...tint} />
    <circle cx="10.8" cy="10.8" r="7.1" />
    <path d="M20.2 20.2l-4.2-4.2" />
  </>
));
export const SearchIcon = Search;

export const Send = createIcon('Send', ({ tint }) => (
  <>
    <path d="M20.6 3.4l-6.4 17.2a.7.7 0 0 1-1.3.05l-3.25-6.75-6.75-3.25a.7.7 0 0 1 .05-1.3L20.6 3.4Z" {...tint} />
    <path d="M20.6 3.4l-6.4 17.2a.7.7 0 0 1-1.3.05l-3.25-6.75-6.75-3.25a.7.7 0 0 1 .05-1.3L20.6 3.4Z" />
    <path d="M20.2 3.8L9.65 14.35" />
  </>
));

export const Mic = createIcon('Mic', ({ tint }) => (
  <>
    <rect x="8.8" y="2.8" width="6.4" height="10.8" rx="3.2" {...tint} />
    <rect x="8.8" y="2.8" width="6.4" height="10.8" rx="3.2" />
    <path d="M5.5 10.8a6.5 6.5 0 0 0 13 0" />
    <path d="M12 17.3v3.9" />
    <path d="M8.8 21.2h6.4" />
  </>
));

// ── Discovery, Ratings & Time ──────────────────────────────────────────────

export const Flame = createIcon('Flame', ({ tint, color }) => (
  <>
    <path
      d="M12.6 2.7c.35 3.1-1.85 5.1-1.85 7.25 0 1.25.88 2.1 2.02 2.1 1.38 0 2.3-1.15 2.48-2.75 2.3 1.75 3.65 4.2 3.65 6.85a6.9 6.9 0 0 1-13.8 0c0-3.3 1.9-5.95 4-8.35 1.1-1.25 2.4-2.85 3.5-5.1Z"
      {...tint}
    />
    <path d="M12.6 2.7c.35 3.1-1.85 5.1-1.85 7.25 0 1.25.88 2.1 2.02 2.1 1.38 0 2.3-1.15 2.48-2.75 2.3 1.75 3.65 4.2 3.65 6.85a6.9 6.9 0 0 1-13.8 0c0-3.3 1.9-5.95 4-8.35 1.1-1.25 2.4-2.85 3.5-5.1Z" />
    <path d="M12 19.6a2.6 2.6 0 0 0 2.6-2.6c0-1.3-.8-2.4-2.1-3.3-.4 1.1-1.1 1.7-1.9 2.2-.7.45-1.2 1.05-1.2 1.85A2.55 2.55 0 0 0 12 19.6Z" fill={color} fillOpacity="0.32" stroke="none" />
  </>
));

export const Star = createIcon('Star', ({ tint, fill }) => (
  <>
    <path
      d="M11.1 3.55a1 1 0 0 1 1.8 0l2.14 4.34a1 1 0 0 0 .75.55l4.79.7a1 1 0 0 1 .55 1.7l-3.47 3.38a1 1 0 0 0-.29.88l.82 4.77a1 1 0 0 1-1.45 1.05l-4.28-2.25a1 1 0 0 0-.93 0l-4.28 2.25a1 1 0 0 1-1.45-1.05l.82-4.77a1 1 0 0 0-.29-.88L2.87 10.84a1 1 0 0 1 .55-1.7l4.79-.7a1 1 0 0 0 .75-.55l2.14-4.34Z"
      {...tint}
    />
    <path
      d="M11.1 3.55a1 1 0 0 1 1.8 0l2.14 4.34a1 1 0 0 0 .75.55l4.79.7a1 1 0 0 1 .55 1.7l-3.47 3.38a1 1 0 0 0-.29.88l.82 4.77a1 1 0 0 1-1.45 1.05l-4.28-2.25a1 1 0 0 0-.93 0l-4.28 2.25a1 1 0 0 1-1.45-1.05l.82-4.77a1 1 0 0 0-.29-.88L2.87 10.84a1 1 0 0 1 .55-1.7l4.79-.7a1 1 0 0 0 .75-.55l2.14-4.34Z"
      fill={fill}
    />
  </>
));

export const TrendingUp = createIcon('TrendingUp', () => (
  <>
    <path d="M21 7.25l-7.2 7.2a1.2 1.2 0 0 1-1.7 0l-2.55-2.55a1.2 1.2 0 0 0-1.7 0L3 16.75" />
    <path d="M15.25 7.25H21V13" />
  </>
));

export const Sparkles = createIcon('Sparkles', ({ tint, color }) => (
  <>
    {/* Primary Apple-Intelligence-style curved 4-point star */}
    <path
      d="M11.2 3.2c.25-.6 1.15-.6 1.4 0l1.15 2.95a5.5 5.5 0 0 0 3.1 3.1l2.95 1.15c.6.25.6 1.15 0 1.4l-2.95 1.15a5.5 5.5 0 0 0-3.1 3.1l-1.15 2.95c-.25.6-1.15.6-1.4 0l-1.15-2.95a5.5 5.5 0 0 0-3.1-3.1L4 11.8c-.6-.25-.6-1.15 0-1.4l2.95-1.15a5.5 5.5 0 0 0 3.1-3.1L11.2 3.2Z"
      {...tint}
    />
    <path d="M11.2 3.2c.25-.6 1.15-.6 1.4 0l1.15 2.95a5.5 5.5 0 0 0 3.1 3.1l2.95 1.15c.6.25.6 1.15 0 1.4l-2.95 1.15a5.5 5.5 0 0 0-3.1 3.1l-1.15 2.95c-.25.6-1.15.6-1.4 0l-1.15-2.95a5.5 5.5 0 0 0-3.1-3.1L4 11.8c-.6-.25-.6-1.15 0-1.4l2.95-1.15a5.5 5.5 0 0 0 3.1-3.1L11.2 3.2Z" />
    {/* Secondary solid mini sparkle accent */}
    <path
      d="M19.2 15.2l.55 1.35a2.1 2.1 0 0 0 1.15 1.15l1.35.55-1.35.55a2.1 2.1 0 0 0-1.15 1.15l-.55 1.35-.55-1.35a2.1 2.1 0 0 0-1.15-1.15l-1.35-.55 1.35-.55a2.1 2.1 0 0 0 1.15-1.15l.55-1.35Z"
      fill={color}
      stroke="none"
    />
  </>
));

export const History = createIcon('History', ({ tint }) => (
  <>
    <circle cx="12" cy="12" r="8.25" {...tint} />
    <path d="M3.75 12a8.25 8.25 0 1 0 2.4-5.85L3.75 8.5" />
    <path d="M3.75 4v4.5h4.5" />
    <path d="M12 7.8v4.35l3.1 1.85" />
  </>
));

export const Clock = createIcon('Clock', ({ tint }) => (
  <>
    <circle cx="12" cy="12" r="9.25" {...tint} />
    <circle cx="12" cy="12" r="9.25" />
    <path d="M12 7.2V12l3.3 2" />
  </>
));
export const Clock3 = Clock;

export const Calendar = createIcon('Calendar', ({ tint }) => (
  <>
    <path d="M3.25 7.5A3 3 0 0 1 6.25 4.5h11.5a3 3 0 0 1 3 3V9.5H3.25v-2Z" {...tint} />
    <rect x="3.25" y="4.5" width="17.5" height="16.25" rx="3" />
    <path d="M16 2.75v3.5" />
    <path d="M8 2.75v3.5" />
    <path d="M3.25 9.5h17.5" />
    <path d="M8.25 13.75h.01M12 13.75h.01M15.75 13.75h.01M8.25 17.25h.01M12 17.25h.01" strokeWidth={2.2} />
  </>
));

export const CalendarClock = createIcon('CalendarClock', ({ tint }) => (
  <>
    <circle cx="16.5" cy="16.5" r="4.5" {...tint} />
    <path d="M20.5 10.2V7.2a2.7 2.7 0 0 0-2.7-2.7H6.2a2.7 2.7 0 0 0-2.7 2.7v10.6a2.7 2.7 0 0 0 2.7 2.7h4" />
    <path d="M16 2.75v3.5" />
    <path d="M8 2.75v3.5" />
    <path d="M3.5 9.5h17" />
    <circle cx="16.5" cy="16.5" r="4.5" />
    <path d="M16.5 14.4v2.1l1.45 1" />
  </>
));

// ── People, Auth & Metadata ────────────────────────────────────────────────

export const User = createIcon('User', ({ tint }) => (
  <>
    <circle cx="12" cy="8" r="3.9" {...tint} />
    <circle cx="12" cy="8" r="3.9" />
    <path d="M4.75 20.25a7.25 7.25 0 0 1 14.5 0" />
  </>
));

export const Users = createIcon('Users', ({ tint }) => (
  <>
    <circle cx="9.2" cy="8.2" r="3.4" {...tint} />
    <circle cx="9.2" cy="8.2" r="3.4" />
    <path d="M3 19.75a6.2 6.2 0 0 1 12.4 0" />
    <circle cx="16.6" cy="9.2" r="2.6" />
    <path d="M16.8 14.4a4.8 4.8 0 0 1 4.45 5.35" />
  </>
));

export const UserPlus = createIcon('UserPlus', ({ tint }) => (
  <>
    <circle cx="9.5" cy="8" r="3.7" {...tint} />
    <circle cx="9.5" cy="8" r="3.7" />
    <path d="M3.2 19.75a6.3 6.3 0 0 1 12.6 0" />
    <path d="M19 8v5.5" />
    <path d="M16.25 10.75h5.5" />
  </>
));

export const LogIn = createIcon('LogIn', () => (
  <>
    <path d="M14.5 3.75h3.5a2.5 2.5 0 0 1 2.5 2.5v11.5a2.5 2.5 0 0 1-2.5 2.5h-3.5" />
    <path d="M10.25 16.75L15 12l-4.75-4.75" />
    <path d="M15 12H3.5" />
  </>
));

export const LogOut = createIcon('LogOut', () => (
  <>
    <path d="M9.5 20.25H6a2.5 2.5 0 0 1-2.5-2.5V6.25A2.5 2.5 0 0 1 6 3.75h3.5" />
    <path d="M15.75 16.75L20.5 12l-4.75-4.75" />
    <path d="M20.5 12H9" />
  </>
));

export const MapPin = createIcon('MapPin', ({ tint }) => (
  <>
    <path d="M19.25 10.2c0 5.3-7.25 11.1-7.25 11.1S4.75 15.5 4.75 10.2a7.25 7.25 0 1 1 14.5 0Z" {...tint} />
    <path d="M19.25 10.2c0 5.3-7.25 11.1-7.25 11.1S4.75 15.5 4.75 10.2a7.25 7.25 0 1 1 14.5 0Z" />
    <circle cx="12" cy="10.2" r="2.5" />
  </>
));

export const Briefcase = createIcon('Briefcase', ({ tint }) => (
  <>
    <rect x="2.75" y="7" width="18.5" height="13.25" rx="3" {...tint} />
    <rect x="2.75" y="7" width="18.5" height="13.25" rx="3" />
    <path d="M8.75 7V5.2a2 2 0 0 1 2-2h2.5a2 2 0 0 1 2 2V7" />
    <path d="M2.75 12.6h18.5" />
  </>
));

export const MessageSquare = createIcon('MessageSquare', ({ tint }) => (
  <>
    <path d="M20.75 14.8a2.8 2.8 0 0 1-2.8 2.8H8.4l-4.4 3.4a.5.5 0 0 1-.8-.4V6.05a2.8 2.8 0 0 1 2.8-2.8h11.95a2.8 2.8 0 0 1 2.8 2.8v8.75Z" {...tint} />
    <path d="M20.75 14.8a2.8 2.8 0 0 1-2.8 2.8H8.4l-4.4 3.4a.5.5 0 0 1-.8-.4V6.05a2.8 2.8 0 0 1 2.8-2.8h11.95a2.8 2.8 0 0 1 2.8 2.8v8.75Z" />
  </>
));

export const Tag = createIcon('Tag', ({ tint, color }) => (
  <>
    <path d="M12.5 3.1H6.1a3 3 0 0 0-3 3v6.4a3 3 0 0 0 .88 2.12l6.8 6.8a2.6 2.6 0 0 0 3.68 0l5.96-5.96a2.6 2.6 0 0 0 0-3.68l-6.8-6.8A3 3 0 0 0 12.5 3.1Z" {...tint} />
    <path d="M12.5 3.1H6.1a3 3 0 0 0-3 3v6.4a3 3 0 0 0 .88 2.12l6.8 6.8a2.6 2.6 0 0 0 3.68 0l5.96-5.96a2.6 2.6 0 0 0 0-3.68l-6.8-6.8A3 3 0 0 0 12.5 3.1Z" />
    <circle cx="7.8" cy="7.8" r="1.25" fill={color} stroke="none" />
  </>
));

export const Globe = createIcon('Globe', ({ tint }) => (
  <>
    <circle cx="12" cy="12" r="9.25" {...tint} />
    <circle cx="12" cy="12" r="9.25" />
    <path d="M2.75 12h18.5" />
    <path d="M12 2.75a14 14 0 0 1 0 18.5 14 14 0 0 1 0-18.5Z" />
  </>
));

export const ListOrdered = createIcon('ListOrdered', () => (
  <>
    <path d="M10.2 6.2h10.3" />
    <path d="M10.2 12h10.3" />
    <path d="M10.2 17.8h10.3" />
    <path d="M4.2 6h1.5v4.2" />
    <path d="M4.2 10.2h3" />
    <path d="M4.2 15.6a1.5 1.5 0 0 1 3 0c0 1.2-3 2.4-3 3.4h3" />
  </>
));

// ── System, Status & AI ────────────────────────────────────────────────────

export const Shield = createIcon('Shield', ({ tint }) => (
  <>
    <path d="M12 2.8l7.4 2.9a1.4 1.4 0 0 1 .85 1.28v4.85c0 4.85-3.25 8.3-8.25 9.8-5-1.5-8.25-4.95-8.25-9.8V6.98c0-.57.34-1.08.85-1.28L12 2.8Z" {...tint} />
    <path d="M12 2.8l7.4 2.9a1.4 1.4 0 0 1 .85 1.28v4.85c0 4.85-3.25 8.3-8.25 9.8-5-1.5-8.25-4.95-8.25-9.8V6.98c0-.57.34-1.08.85-1.28L12 2.8Z" />
    <path d="M9.4 12.1l1.8 1.8 3.6-3.9" />
  </>
));

export const AlertTriangle = createIcon('AlertTriangle', ({ tint, color }) => (
  <>
    <path d="M10.25 4.1L2.5 17.6a2 2 0 0 0 1.74 3h15.52a2 2 0 0 0 1.74-3L13.75 4.1a2 2 0 0 0-3.5 0Z" {...tint} />
    <path d="M10.25 4.1L2.5 17.6a2 2 0 0 0 1.74 3h15.52a2 2 0 0 0 1.74-3L13.75 4.1a2 2 0 0 0-3.5 0Z" />
    <path d="M12 9.4v4.3" />
    <circle cx="12" cy="17.1" r="0.95" fill={color} stroke="none" />
  </>
));

export const Info = createIcon('Info', ({ tint, color }) => (
  <>
    <circle cx="12" cy="12" r="9.25" {...tint} />
    <circle cx="12" cy="12" r="9.25" />
    <path d="M12 16v-4.2" />
    <circle cx="12" cy="8.3" r="0.95" fill={color} stroke="none" />
  </>
));

export const Server = createIcon('Server', ({ tint, color }) => (
  <>
    <rect x="3" y="3.5" width="18" height="7" rx="2.4" {...tint} />
    <rect x="3" y="13.5" width="18" height="7" rx="2.4" {...tint} />
    <rect x="3" y="3.5" width="18" height="7" rx="2.4" />
    <rect x="3" y="13.5" width="18" height="7" rx="2.4" />
    <circle cx="7" cy="7" r="0.95" fill={color} stroke="none" />
    <circle cx="7" cy="17" r="0.95" fill={color} stroke="none" />
  </>
));

export const Database = createIcon('Database', ({ tint }) => (
  <>
    <ellipse cx="12" cy="5.7" rx="8.25" ry="2.9" {...tint} />
    <ellipse cx="12" cy="5.7" rx="8.25" ry="2.9" />
    <path d="M3.75 5.7v12.6c0 1.6 3.7 2.9 8.25 2.9s8.25-1.3 8.25-2.9V5.7" />
    <path d="M3.75 12c0 1.6 3.7 2.9 8.25 2.9s8.25-1.3 8.25-2.9" />
  </>
));

export const Cpu = createIcon('Cpu', ({ tint }) => (
  <>
    <rect x="6" y="6" width="12" height="12" rx="2.8" {...tint} />
    <rect x="6" y="6" width="12" height="12" rx="2.8" />
    <rect x="9.5" y="9.5" width="5" height="5" rx="1.2" />
    <path d="M9.2 2.75V6M14.8 2.75V6M9.2 18v3.25M14.8 18v3.25M2.75 9.2H6M2.75 14.8H6M18 9.2h3.25M18 14.8h3.25" />
  </>
));

export const Loader2 = createIcon('Loader2', () => (
  <>
    <circle cx="12" cy="12" r="8.75" strokeOpacity="0.2" />
    <path d="M20.75 12a8.75 8.75 0 0 0-8.75-8.75" />
  </>
));
export const Loader2Icon = Loader2;
export const LoaderIcon = Loader2;

export const CircleIcon = createIcon('CircleIcon', ({ tint }) => (
  <>
    <circle cx="12" cy="12" r="8.75" {...tint} />
    <circle cx="12" cy="12" r="8.75" />
  </>
));

export const MoreHorizontal = createIcon('MoreHorizontal', ({ color }) => (
  <>
    <circle cx="5.5" cy="12" r="1.5" fill={color} stroke="none" />
    <circle cx="12" cy="12" r="1.5" fill={color} stroke="none" />
    <circle cx="18.5" cy="12" r="1.5" fill={color} stroke="none" />
  </>
));
export const MoreHorizontalIcon = MoreHorizontal;

export const GripVerticalIcon = createIcon('GripVerticalIcon', ({ color }) => (
  <>
    <circle cx="9.2" cy="6.2" r="1.15" fill={color} stroke="none" />
    <circle cx="14.8" cy="6.2" r="1.15" fill={color} stroke="none" />
    <circle cx="9.2" cy="12" r="1.15" fill={color} stroke="none" />
    <circle cx="14.8" cy="12" r="1.15" fill={color} stroke="none" />
    <circle cx="9.2" cy="17.8" r="1.15" fill={color} stroke="none" />
    <circle cx="14.8" cy="17.8" r="1.15" fill={color} stroke="none" />
  </>
));

export const LayoutGrid = createIcon('LayoutGrid', ({ tint }) => (
  <>
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.8" {...tint} />
    <rect x="13.5" y="3.5" width="7" height="7" rx="1.8" {...tint} />
    <rect x="3.5" y="13.5" width="7" height="7" rx="1.8" {...tint} />
    <rect x="13.5" y="13.5" width="7" height="7" rx="1.8" {...tint} />
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.8" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="1.8" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="1.8" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="1.8" />
  </>
));

export const Lightbulb = createIcon('Lightbulb', ({ tint }) => (
  <>
    <path d="M15.2 14.4c.85-1 2.3-2.3 2.3-4.9a5.5 5.5 0 1 0-11 0c0 2.6 1.45 3.9 2.3 4.9.55.65.85 1.45.85 2.35h4.7c0-.9.3-1.7.85-2.35Z" {...tint} />
    <path d="M15.2 14.4c.85-1 2.3-2.3 2.3-4.9a5.5 5.5 0 1 0-11 0c0 2.6 1.45 3.9 2.3 4.9.55.65.85 1.45.85 2.35h4.7c0-.9.3-1.7.85-2.35Z" />
    <path d="M9.5 19.6h5" />
    <path d="M10.4 21.5h3.2" />
  </>
));

export const Bot = createIcon('Bot', ({ tint, color }) => (
  <>
    <rect x="4" y="7" width="16" height="12.2" rx="3.8" {...tint} />
    <path d="M12 7V4" />
    <circle cx="12" cy="3.2" r="1.1" fill={color} stroke="none" />
    <rect x="4" y="7" width="16" height="12.2" rx="3.8" />
    <circle cx="9.2" cy="12.6" r="1.2" fill={color} stroke="none" />
    <circle cx="14.8" cy="12.6" r="1.2" fill={color} stroke="none" />
    <path d="M9.6 16h4.8" />
  </>
));

export const Wand2 = createIcon('Wand2', ({ tint, color }) => (
  <>
    <path d="M14.7 4.4a1.4 1.4 0 0 1 2 0l2.9 2.9a1.4 1.4 0 0 1 0 2L9.3 19.6a1.4 1.4 0 0 1-2 0l-2.9-2.9a1.4 1.4 0 0 1 0-2L14.7 4.4Z" {...tint} />
    <path d="M14.7 4.4a1.4 1.4 0 0 1 2 0l2.9 2.9a1.4 1.4 0 0 1 0 2L9.3 19.6a1.4 1.4 0 0 1-2 0l-2.9-2.9a1.4 1.4 0 0 1 0-2L14.7 4.4Z" />
    <path d="M12.3 6.8l4.9 4.9" />
    <path d="M5.2 3.2l.45 1.15L6.8 4.8l-1.15.45L5.2 6.4l-.45-1.15L3.6 4.8l1.15-.45.45-1.15Z" fill={color} stroke="none" />
  </>
));

export const Dice6 = createIcon('Dice6', ({ tint, color }) => (
  <>
    <rect x="3.25" y="3.25" width="17.5" height="17.5" rx="3.8" {...tint} />
    <rect x="3.25" y="3.25" width="17.5" height="17.5" rx="3.8" />
    <circle cx="8.6" cy="8.2" r="1.15" fill={color} stroke="none" />
    <circle cx="8.6" cy="12" r="1.15" fill={color} stroke="none" />
    <circle cx="8.6" cy="15.8" r="1.15" fill={color} stroke="none" />
    <circle cx="15.4" cy="8.2" r="1.15" fill={color} stroke="none" />
    <circle cx="15.4" cy="12" r="1.15" fill={color} stroke="none" />
    <circle cx="15.4" cy="15.8" r="1.15" fill={color} stroke="none" />
  </>
));

export const RefreshCw = createIcon('RefreshCw', () => (
  <>
    <path d="M3.5 12a8.5 8.5 0 0 1 14.5-6l2.5 2.5" />
    <path d="M20.5 3.5v5h-5" />
    <path d="M20.5 12a8.5 8.5 0 0 1-14.5 6L3.5 15.5" />
    <path d="M8.5 15.5h-5v5" />
  </>
));
