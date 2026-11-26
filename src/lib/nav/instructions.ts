import type { Maneuver, ManeuverModifier } from '@/lib/routing/types';

export type ManeuverIcon =
  | 'straight'
  | 'slight-right'
  | 'right'
  | 'sharp-right'
  | 'slight-left'
  | 'left'
  | 'sharp-left'
  | 'uturn'
  | 'roundabout'
  | 'merge'
  | 'fork-left'
  | 'fork-right'
  | 'arrive';

const TURN: Record<ManeuverModifier, string> = {
  uturn: 'Quay đầu',
  'sharp right': 'Rẽ gắt phải',
  right: 'Rẽ phải',
  'slight right': 'Chếch phải',
  straight: 'Đi thẳng',
  'slight left': 'Chếch trái',
  left: 'Rẽ trái',
  'sharp left': 'Rẽ gắt trái',
};

const side = (mod: ManeuverModifier | undefined) => (mod?.includes('left') ? 'trái' : 'phải');

/** Khoảng cách hiển thị: < 1 km theo bội 50 m, < 10 km một chữ số thập phân, còn lại làm tròn km. */
export function distanceText(m: number): string {
  const d = Math.max(0, m);
  if (d < 50) return `${Math.round(d / 10) * 10} m`;
  const r50 = Math.round(d / 50) * 50;
  if (r50 < 1000) return `${r50} m`;
  const km = d / 1000;
  if (km < 9.95) {
    const v = Math.round(km * 10) / 10;
    return `${Number.isInteger(v) ? v : v.toFixed(1).replace('.', ',')} km`;
  }
  return `${Math.round(km)} km`;
}

const into = (name: string) => (name ? ` vào ${name}` : '');

/** Câu ngắn trên thẻ chỉ đường. stopName: tên điểm dừng cho arrive_*. */
export function maneuverText(m: Maneuver, stopName?: string): string {
  switch (m.type) {
    case 'arrive_stop': {
      const base = `Đến điểm dừng ${(m.stopSeq ?? 0) + 1}`;
      return stopName ? `${base}: ${stopName}` : base;
    }
    case 'arrive_final':
      return stopName ? `Đến nơi: ${stopName}` : 'Đến nơi';
    case 'depart':
      return m.name ? `Xuất phát theo ${m.name}` : 'Xuất phát';
    case 'uturn':
      return `Quay đầu${into(m.name)}`;
    case 'roundabout':
      return m.exit ? `Vào vòng xuyến, lối ra thứ ${m.exit}` : 'Vào vòng xuyến';
    case 'exit_roundabout':
      return `Ra khỏi vòng xuyến${into(m.name)}`;
    case 'merge':
      return m.name ? `Nhập vào ${m.name}` : 'Nhập làn';
    case 'on_ramp':
      return `Lên đường dẫn bên ${side(m.modifier)}${into(m.name)}`;
    case 'off_ramp':
      return `Đi vào lối ra bên ${side(m.modifier)}${into(m.name)}`;
    case 'fork':
      return `Giữ bên ${side(m.modifier)}${into(m.name)}`;
    case 'new_name':
      return m.name ? `Tiếp tục vào ${m.name}` : 'Tiếp tục đi thẳng';
    case 'end_of_road':
      return `Cuối đường ${(m.modifier ? TURN[m.modifier] : 'Rẽ').toLowerCase()}${into(m.name)}`;
    default:
      return `${m.modifier ? TURN[m.modifier] : 'Đi tiếp'}${into(m.name)}`;
  }
}

function spokenDistance(m: number): string {
  if (m < 1000) return `${Math.round(m / 50) * 50 || Math.round(m)} mét`;
  const v = Math.round(m / 100) / 10;
  return `${Number.isInteger(v) ? v : String(v).replace('.', ',')} ki lô mét`;
}

/** Câu đọc to. distanceM = null → đọc ngay ("Rẽ phải vào …"). */
export function spokenText(m: Maneuver, distanceM: number | null, stopName?: string): string {
  const text = maneuverText(m, stopName);
  if (distanceM === null) return text;
  return `${spokenDistance(distanceM)} nữa, ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}

export function maneuverIcon(m: Maneuver): ManeuverIcon {
  switch (m.type) {
    case 'arrive_stop':
    case 'arrive_final':
      return 'arrive';
    case 'uturn':
      return 'uturn';
    case 'roundabout':
    case 'exit_roundabout':
      return 'roundabout';
    case 'merge':
      return 'merge';
    case 'fork':
      return m.modifier?.includes('left') ? 'fork-left' : 'fork-right';
    case 'depart':
      return 'straight';
  }
  switch (m.modifier) {
    case 'uturn':
      return 'uturn';
    case 'sharp right':
      return 'sharp-right';
    case 'right':
      return 'right';
    case 'slight right':
      return 'slight-right';
    case 'slight left':
      return 'slight-left';
    case 'left':
      return 'left';
    case 'sharp left':
      return 'sharp-left';
    default:
      return 'straight';
  }
}
