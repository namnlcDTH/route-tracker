import type { Maneuver } from '@/lib/routing/types';
import { cumulativeDistances } from '@/lib/speed/simulator';
import type { LngLat } from '@/lib/types';

/** Bước sau nữa chỉ hiện khi cách bước kế tiếp dưới mức này. */
export const AFTER_WITHIN_M = 1000;

export interface Guidance {
  next: Maneuver;
  /** Quãng đường dọc tuyến tới bước kế tiếp (m). */
  distanceM: number;
  /** Bước ngay sau bước kế tiếp, nếu gần. */
  after: Maneuver | null;
  /** Tên đường đang đi (có thể rỗng). */
  currentName: string;
}

export interface Guide {
  /** seg: đoạn đã khớp trên tuyến; t: vị trí trong đoạn [0..1]. */
  at(seg: number, t: number): Guidance | null;
}

export function createGuide(geometry: LngLat[], maneuvers: Maneuver[]): Guide {
  const cum = cumulativeDistances(geometry);
  const list = [...maneuvers].sort((a, b) => a.at - b.at);
  const posOf = (m: Maneuver) => cum[Math.min(m.at, cum.length - 1)] ?? 0;
  return {
    at(seg, t) {
      if (!list.length || seg < 0 || seg >= cum.length - 1) return null;
      const pos = cum[seg] + (cum[seg + 1] - cum[seg]) * Math.max(0, Math.min(1, t));
      const i = list.findIndex((m) => posOf(m) - pos > 0.5);
      if (i < 0) return null;
      const next = list[i];
      const nextPos = posOf(next);
      const cand = list[i + 1];
      const after = cand && next.type !== 'arrive_final' && posOf(cand) - nextPos < AFTER_WITHIN_M ? cand : null;
      const current = i > 0 ? list[i - 1] : null;
      return { next, distanceM: nextPos - pos, after, currentName: current?.name ?? '' };
    },
  };
}

const rad = (d: number) => (d * Math.PI) / 180;

/** Hướng của đoạn seg (độ, 0 = bắc, theo chiều kim đồng hồ). */
export function routeBearing(geometry: LngLat[], seg: number): number | null {
  const a = geometry[seg];
  const b = geometry[seg + 1];
  if (!a || !b) return null;
  const φ1 = rad(a[1]);
  const φ2 = rad(b[1]);
  const Δλ = rad(b[0] - a[0]);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
