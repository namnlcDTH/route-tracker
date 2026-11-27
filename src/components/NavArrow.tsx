import type { ManeuverIcon } from '@/lib/nav/instructions';

const PATHS: Record<ManeuverIcon, string> = {
  straight: 'M12 21V5M6 11l6-6 6 6',
  'slight-right': 'M8 21v-8l8-8M10 5h6v6',
  right: 'M7 21v-8a4 4 0 0 1 4-4h9M15 4l5 5-5 5',
  'sharp-right': 'M7 3v10a4 4 0 0 0 4 4h0l8-8M13 9h6v6',
  'slight-left': 'M16 21v-8L8 5M14 5H8v6',
  left: 'M17 21v-8a4 4 0 0 0-4-4H4M9 4 4 9l5 5',
  'sharp-left': 'M17 3v10a4 4 0 0 1-4 4h0L5 9M11 9H5v6',
  uturn: 'M8 21V9a5 5 0 0 1 10 0v4M14 10l4 4 4-4',
  roundabout: 'M12 21v-6M12 15a4 4 0 1 1 4-4M16 11V5M13 8l3-3 3 3',
  merge: 'M6 21c0-6 6-8 6-14M18 21c0-6-6-8-6-14M8 9l4-5 4 5',
  'fork-left': 'M12 21v-7l-5-5V4M12 14l5-5V4M4 7l3-3 3 3',
  'fork-right': 'M12 21v-7l5-5V4M12 14 7 9V4M14 7l3-3 3 3',
  arrive: 'M12 21s-6-6.2-6-11a6 6 0 0 1 12 0c0 4.8-6 11-6 11ZM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
};

/** Mũi tên chỉ hướng theo loại thao tác. */
export function NavArrow({ icon, size = 44, dim = false }: { icon: ManeuverIcon; size?: number; dim?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={dim ? 0.45 : 1}
    >
      <path d={PATHS[icon]} />
    </svg>
  );
}

/** Mũi tên cho một hướng làn của Mapbox ('left', 'slight right', 'straight', 'uturn'…). */
export function laneIcon(indication: string): ManeuverIcon {
  switch (indication) {
    case 'left':
      return 'left';
    case 'sharp left':
      return 'sharp-left';
    case 'slight left':
      return 'slight-left';
    case 'right':
      return 'right';
    case 'sharp right':
      return 'sharp-right';
    case 'slight right':
      return 'slight-right';
    case 'uturn':
      return 'uturn';
    default:
      return 'straight';
  }
}
