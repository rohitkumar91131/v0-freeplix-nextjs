import React from 'react';

export interface IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  strokeWidth?: number | string;
}

function createIcon(
  displayName: string,
  renderPaths: (props: { fill?: string; strokeWidth: number | string }) => React.ReactNode
) {
  const IconComponent = React.forwardRef<SVGSVGElement, IconProps>(
    (
      {
        size,
        color = 'currentColor',
        strokeWidth = 1.85,
        fill = 'none',
        className,
        width,
        height,
        ...rest
      },
      ref
    ) => (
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
        {renderPaths({ fill, strokeWidth })}
      </svg>
    )
  );
  IconComponent.displayName = displayName;
  return IconComponent;
}

// ── Navigation & Arrows ────────────────────────────────────────────────────

export const ArrowLeft = createIcon('ArrowLeft', () => (
  <>
    <path d="M19 12H5" />
    <path d="M12 19l-7-7 7-7" />
  </>
));

export const ArrowRight = createIcon('ArrowRight', () => (
  <>
    <path d="M5 12h14" />
    <path d="M12 5l7 7-7 7" />
  </>
));

export const ArrowUp = createIcon('ArrowUp', () => (
  <>
    <path d="M12 19V5" />
    <path d="M5 12l7-7 7 7" />
  </>
));

export const ChevronLeft = createIcon('ChevronLeft', () => (
  <path d="M15 18l-6-6 6-6" />
));
export const ChevronLeftIcon = ChevronLeft;

export const ChevronRight = createIcon('ChevronRight', () => (
  <path d="M9 18l6-6-6-6" />
));
export const ChevronRightIcon = ChevronRight;

export const ChevronDown = createIcon('ChevronDown', () => (
  <path d="M6 9l6 6 6-6" />
));
export const ChevronDownIcon = ChevronDown;

export const ChevronUp = createIcon('ChevronUp', () => (
  <path d="M18 15l-6-6-6 6" />
));
export const ChevronUpIcon = ChevronUp;

export const ExternalLink = createIcon('ExternalLink', () => (
  <>
    <path d="M15 3h6v6" />
    <path d="M10 14L21 3" />
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
  </>
));

export const PanelLeftIcon = createIcon('PanelLeftIcon', () => (
  <>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M9 3v18" />
  </>
));

// ── Media, Cinema & Galleries ──────────────────────────────────────────────

export const Film = createIcon('Film', () => (
  <>
    <rect x="2.5" y="3.5" width="19" height="17" rx="2.5" />
    <path d="M7 3.5v17" />
    <path d="M17 3.5v17" />
    <path d="M2.5 8.5H7" />
    <path d="M2.5 15.5H7" />
    <path d="M17 8.5h4.5" />
    <path d="M17 15.5h4.5" />
    <path d="M7 12h10" />
  </>
));

export const Tv = createIcon('Tv', () => (
  <>
    <rect x="2.5" y="7" width="19" height="13" rx="2.5" />
    <path d="M16.5 2.5L12 7 7.5 2.5" />
  </>
));

export const Clapperboard = createIcon('Clapperboard', () => (
  <>
    <path d="M3 10.5h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8Z" />
    <path d="M3 10.5V6.8a2 2 0 0 1 1.55-1.95l13.9-3.1a1.5 1.5 0 0 1 1.8 1.15l.75 3.35L3 10.5Z" />
    <path d="M7.5 4.2l2.3 5.1" />
    <path d="M13.2 2.9l2.3 5.1" />
  </>
));

export const Play = createIcon('Play', () => (
  <polygon points="6.5 4.5 19.5 12 6.5 19.5 6.5 4.5" />
));

export const Video = createIcon('Video', () => (
  <>
    <rect x="2.5" y="6" width="13.5" height="12" rx="2.5" />
    <path d="M16 10.5l5.5-3.2v9.4L16 13.5" />
  </>
));

export const Radio = createIcon('Radio', () => (
  <>
    <circle cx="12" cy="12" r="2" />
    <path d="M16.2 7.8a6 6 0 0 1 0 8.4" />
    <path d="M7.8 16.2a6 6 0 0 1 0-8.4" />
    <path d="M19.1 4.9a10 10 0 0 1 0 14.2" />
    <path d="M4.9 19.1a10 10 0 0 1 0-14.2" />
  </>
));

export const Popcorn = createIcon('Popcorn', () => (
  <>
    <path d="M18 8a2 2 0 0 0 0-4 2.2 2.2 0 0 0-3.5-1.4A2.5 2.5 0 0 0 9.5 2.6 2.2 2.2 0 0 0 6 4a2 2 0 0 0 0 4" />
    <path d="M5 8h14l-1.6 12.5a1.5 1.5 0 0 1-1.5 1.5H8.1a1.5 1.5 0 0 1-1.5-1.5L5 8Z" />
    <path d="M9.5 8l.7 14" />
    <path d="M14.5 8l-.7 14" />
  </>
));

export const ImageIcon = createIcon('ImageIcon', () => (
  <>
    <rect x="3" y="3" width="18" height="18" rx="2.5" />
    <circle cx="8.5" cy="8.5" r="1.5" />
    <path d="M21 15.5l-5-5L5 21" />
  </>
));

export const Images = createIcon('Images', () => (
  <>
    <rect x="6" y="3" width="15" height="13" rx="2" />
    <circle cx="10.5" cy="7.5" r="1.2" />
    <path d="M21 12.5l-4-4-6.5 7.5" />
    <path d="M3 8v10a2 2 0 0 0 2 2h12" />
  </>
));

export const Layers = createIcon('Layers', () => (
  <>
    <polygon points="12 2.5 21.5 7.5 12 12.5 2.5 7.5 12 2.5" />
    <path d="M2.5 12.5L12 17.5l9.5-5" />
    <path d="M2.5 17L12 22l9.5-5" />
  </>
));

// ── User Actions & Lists ───────────────────────────────────────────────────

export const Heart = createIcon('Heart', () => (
  <path d="M19.5 12.6L12 20.2l-7.5-7.6A5.2 5.2 0 0 1 12 5.4a5.2 5.2 0 0 1 7.5 7.2Z" />
));

export const Bookmark = createIcon('Bookmark', () => (
  <path d="M19 21l-7-4.5L5 21V5.5A2.5 2.5 0 0 1 7.5 3h9A2.5 2.5 0 0 1 19 5.5V21Z" />
));

export const CheckCircle = createIcon('CheckCircle', () => (
  <>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M8.5 12.3l2.4 2.4 4.8-5.2" />
  </>
));

export const CheckIcon = createIcon('CheckIcon', () => (
  <path d="M20 6L9 17l-5-5" />
));

export const Trash2 = createIcon('Trash2', () => (
  <>
    <path d="M3.5 6h17" />
    <path d="M8.5 6V4a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 15.5 4v2" />
    <path d="M18.5 6l-.9 13.5a2 2 0 0 1-2 1.8H8.4a2 2 0 0 1-2-1.8L5.5 6" />
    <path d="M10 10.5v6" />
    <path d="M14 10.5v6" />
  </>
));

export const Plus = createIcon('Plus', () => (
  <>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </>
));

export const MinusIcon = createIcon('MinusIcon', () => (
  <path d="M5 12h14" />
));

export const X = createIcon('X', () => (
  <>
    <path d="M18 6L6 18" />
    <path d="M6 6l12 12" />
  </>
));
export const XIcon = X;

export const Search = createIcon('Search', () => (
  <>
    <circle cx="10.8" cy="10.8" r="7.2" />
    <path d="M20.5 20.5l-4.4-4.4" />
  </>
));
export const SearchIcon = Search;

export const Send = createIcon('Send', () => (
  <>
    <path d="M21 3L10 14" />
    <path d="M21 3l-6.8 18-3.8-7.4L3 9.8 21 3Z" />
  </>
));

export const Mic = createIcon('Mic', () => (
  <>
    <rect x="9" y="2.5" width="6" height="11" rx="3" />
    <path d="M5.5 10.5a6.5 6.5 0 0 0 13 0" />
    <path d="M12 17v4.5" />
    <path d="M8.5 21.5h7" />
  </>
));

// ── Discovery, Ratings & Time ──────────────────────────────────────────────

export const Flame = createIcon('Flame', () => (
  <path d="M12.2 2.5c.4 3.1-1.9 5.2-1.9 7.6 0 1.3.9 2.3 2.1 2.3 1.4 0 2.3-1.2 2.4-2.8 2.4 1.6 3.7 4 3.7 6.5a6.5 6.5 0 0 1-13 0c0-3.4 2-6.1 4.1-8.5.9-1 1.9-2.8 2.6-5.1Z" />
));

export const Star = createIcon('Star', () => (
  <polygon points="12 2.6 14.9 8.5 21.4 9.4 16.7 14 17.8 20.5 12 17.4 6.2 20.5 7.3 14 2.6 9.4 9.1 8.5 12 2.6" />
));

export const TrendingUp = createIcon('TrendingUp', () => (
  <>
    <polyline points="21.5 7 13.5 15 8.5 10 2.5 16" />
    <polyline points="15.5 7 21.5 7 21.5 13" />
  </>
));

export const Sparkles = createIcon('Sparkles', () => (
  <>
    <path d="M12 3l1.7 4.7L18.5 9.5l-4.8 1.8L12 16l-1.7-4.7L5.5 9.5l4.8-1.8L12 3Z" />
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
    <path d="M5 3l.6 1.6L7.2 5.2 5.6 5.8 5 7.4l-.6-1.6L2.8 5.2l1.6-.6L5 3Z" />
  </>
));

export const History = createIcon('History', () => (
  <>
    <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6L3.5 8.5" />
    <path d="M3.5 3.5v5h5" />
    <path d="M12 7.5v4.8l3.2 1.9" />
  </>
));

export const Clock = createIcon('Clock', () => (
  <>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M12 6.8V12l3.5 2" />
  </>
));
export const Clock3 = Clock;

export const Calendar = createIcon('Calendar', () => (
  <>
    <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" />
    <path d="M16 2.5v4" />
    <path d="M8 2.5v4" />
    <path d="M3 9.5h18" />
  </>
));

export const CalendarClock = createIcon('CalendarClock', () => (
  <>
    <path d="M20.5 10.5V6.5a2 2 0 0 0-2-2h-13a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4.5" />
    <path d="M16 2.5v4" />
    <path d="M8 2.5v4" />
    <path d="M3.5 9.5h17" />
    <circle cx="16.5" cy="16.5" r="4.5" />
    <path d="M16.5 14.5v2l1.4 1" />
  </>
));

// ── People, Auth & Metadata ────────────────────────────────────────────────

export const User = createIcon('User', () => (
  <>
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
  </>
));

export const Users = createIcon('Users', () => (
  <>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
    <circle cx="16.5" cy="9" r="2.8" />
    <path d="M16.5 14.2a5.2 5.2 0 0 1 5 5.8" />
  </>
));

export const UserPlus = createIcon('UserPlus', () => (
  <>
    <circle cx="9.5" cy="8" r="3.8" />
    <path d="M3 20a6.5 6.5 0 0 1 13 0" />
    <path d="M19 8v6" />
    <path d="M16 11h6" />
  </>
));

export const LogIn = createIcon('LogIn', () => (
  <>
    <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
    <polyline points="10 17 15 12 10 7" />
    <path d="M15 12H3" />
  </>
));

export const LogOut = createIcon('LogOut', () => (
  <>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <path d="M21 12H9" />
  </>
));

export const MapPin = createIcon('MapPin', () => (
  <>
    <path d="M19.5 10.2c0 5.4-7.5 11.3-7.5 11.3S4.5 15.6 4.5 10.2a7.5 7.5 0 1 1 15 0Z" />
    <circle cx="12" cy="10.2" r="2.6" />
  </>
));

export const Briefcase = createIcon('Briefcase', () => (
  <>
    <rect x="2.5" y="7" width="19" height="13.5" rx="2.5" />
    <path d="M8.5 7V5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v2" />
    <path d="M2.5 12.5h19" />
  </>
));

export const MessageSquare = createIcon('MessageSquare', () => (
  <path d="M21 15a2.5 2.5 0 0 1-2.5 2.5H8l-5 4V5.5A2.5 2.5 0 0 1 5.5 3h13A2.5 2.5 0 0 1 21 5.5V15Z" />
));

export const Tag = createIcon('Tag', () => (
  <>
    <path d="M12.6 2.8H5.5a2.5 2.5 0 0 0-2.5 2.5v7.1a2.5 2.5 0 0 0 .73 1.77l7.5 7.5a2.5 2.5 0 0 0 3.54 0l6.4-6.4a2.5 2.5 0 0 0 0-3.54l-7.5-7.5A2.5 2.5 0 0 0 12.6 2.8Z" />
    <circle cx="7.8" cy="7.8" r="1.2" fill="currentColor" stroke="none" />
  </>
));

export const Globe = createIcon('Globe', () => (
  <>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M2.5 12h19" />
    <path d="M12 2.5a14.5 14.5 0 0 1 0 19 14.5 14.5 0 0 1 0-19Z" />
  </>
));

export const ListOrdered = createIcon('ListOrdered', () => (
  <>
    <path d="M10 6h11" />
    <path d="M10 12h11" />
    <path d="M10 18h11" />
    <path d="M4 6h1.5v4" />
    <path d="M4 10h3" />
    <path d="M4 15.5a1.5 1.5 0 0 1 3 0c0 1.2-3 2.5-3 3.5h3" />
  </>
));

// ── System, Status & Misc ──────────────────────────────────────────────────

export const Shield = createIcon('Shield', () => (
  <path d="M12 2.5l8 3.2v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6l8-3.2Z" />
));

export const AlertTriangle = createIcon('AlertTriangle', () => (
  <>
    <path d="M10.3 3.8L2.2 18a2 2 0 0 0 1.7 3h16.2a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0Z" />
    <path d="M12 9.5v4.5" />
    <circle cx="12" cy="17.2" r="0.8" fill="currentColor" stroke="none" />
  </>
));

export const Info = createIcon('Info', () => (
  <>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M12 16v-4.5" />
    <circle cx="12" cy="8.2" r="0.8" fill="currentColor" stroke="none" />
  </>
));

export const Server = createIcon('Server', () => (
  <>
    <rect x="3" y="3.5" width="18" height="7" rx="2" />
    <rect x="3" y="13.5" width="18" height="7" rx="2" />
    <circle cx="7" cy="7" r="0.8" fill="currentColor" stroke="none" />
    <circle cx="7" cy="17" r="0.8" fill="currentColor" stroke="none" />
  </>
));

export const Database = createIcon('Database', () => (
  <>
    <ellipse cx="12" cy="5.5" rx="8.5" ry="3" />
    <path d="M3.5 5.5v13c0 1.66 3.8 3 8.5 3s8.5-1.34 8.5-3v-13" />
    <path d="M3.5 12c0 1.66 3.8 3 8.5 3s8.5-1.34 8.5-3" />
  </>
));

export const Cpu = createIcon('Cpu', () => (
  <>
    <rect x="6" y="6" width="12" height="12" rx="2" />
    <rect x="9.5" y="9.5" width="5" height="5" rx="0.8" />
    <path d="M9 2.5V6M15 2.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5" />
  </>
));

export const Loader2 = createIcon('Loader2', () => (
  <path d="M21 12a9 9 0 1 1-6.22-8.56" />
));
export const Loader2Icon = Loader2;
export const LoaderIcon = Loader2;

export const CircleIcon = createIcon('CircleIcon', () => (
  <circle cx="12" cy="12" r="9" />
));

export const MoreHorizontal = createIcon('MoreHorizontal', () => (
  <>
    <circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" />
  </>
));
export const MoreHorizontalIcon = MoreHorizontal;

export const GripVerticalIcon = createIcon('GripVerticalIcon', () => (
  <>
    <circle cx="9" cy="6" r="1" fill="currentColor" stroke="none" />
    <circle cx="15" cy="6" r="1" fill="currentColor" stroke="none" />
    <circle cx="9" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="15" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="9" cy="18" r="1" fill="currentColor" stroke="none" />
    <circle cx="15" cy="18" r="1" fill="currentColor" stroke="none" />
  </>
));

export const Lightbulb = createIcon('Lightbulb', () => (
  <>
    <path d="M9 18h6" />
    <path d="M10 21.5h4" />
    <path d="M15 14.5c.8-1 2.5-2.3 2.5-5a5.5 5.5 0 1 0-11 0c0 2.7 1.7 4 2.5 5 .5.6.8 1.5.8 2.5h4.4c0-1 .3-1.9.8-2.5Z" />
  </>
));

export const Bot = createIcon('Bot', () => (
  <>
    <path d="M12 7V3.5" />
    <circle cx="12" cy="3" r="1" />
    <rect x="4" y="7" width="16" height="12" rx="3" />
    <circle cx="9.2" cy="12.5" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="14.8" cy="12.5" r="1.1" fill="currentColor" stroke="none" />
    <path d="M9.5 16h5" />
  </>
));

export const Wand2 = createIcon('Wand2', () => (
  <>
    <path d="M15 4l5 5-12 12-5-5L15 4Z" />
    <path d="M12.5 6.5l5 5" />
    <path d="M5 4v3M3.5 5.5h3" />
  </>
));

export const Dice6 = createIcon('Dice6', () => (
  <>
    <rect x="3" y="3" width="18" height="18" rx="3" />
    <circle cx="8.5" cy="8" r="1" fill="currentColor" stroke="none" />
    <circle cx="8.5" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="8.5" cy="16" r="1" fill="currentColor" stroke="none" />
    <circle cx="15.5" cy="8" r="1" fill="currentColor" stroke="none" />
    <circle cx="15.5" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="15.5" cy="16" r="1" fill="currentColor" stroke="none" />
  </>
));

export const RefreshCw = createIcon('RefreshCw', () => (
  <>
    <path d="M3 12a9 9 0 0 1 15.36-6.36L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-15.36 6.36L3 16" />
    <path d="M8 16H3v5" />
  </>
));
