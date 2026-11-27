import type { LatLng, LngLat } from '@/lib/types';
import type { SpeedLimit, SpeedRoute } from '@/lib/speed/zones';

/** Vị trí trên tuyến: đoạn seg (geometry[seg] → geometry[seg+1]) và tỉ lệ t trong đoạn [0..1]. */
export interface RoutePos {
  seg: number;
  t: number;
}

const clampSeg = (geometry: LngLat[], seg: number) => Math.max(0, Math.min(seg, geometry.length - 2));

/** Toạ độ của vị trí trên tuyến (điểm chiếu của xe lên đường). */
export function pointOnRoute(geometry: LngLat[], pos: RoutePos): LatLng {
  if (geometry.length === 1) return { lat: geometry[0][1], lng: geometry[0][0] };
  const s = clampSeg(geometry, pos.seg);
  const t = Math.max(0, Math.min(1, pos.t));
  const a = geometry[s];
  const b = geometry[s + 1];
  return { lat: a[1] + (b[1] - a[1]) * t, lng: a[0] + (b[0] - a[0]) * t };
}

/** Phần tuyến chưa đi: từ vị trí xe tới cuối tuyến. */
export function remainingLine(geometry: LngLat[], pos: RoutePos | null): LngLat[] {
  if (!pos || geometry.length < 2) return geometry;
  const s = clampSeg(geometry, pos.seg);
  const p = pointOnRoute(geometry, { seg: s, t: pos.t });
  return [[p.lng, p.lat], ...geometry.slice(s + 1)];
}

/** Quãng đường từ đầu tuyến tới vị trí (m). cum = cumulativeDistances(geometry). */
export function distanceAt(cum: number[], pos: RoutePos): number {
  const s = Math.max(0, Math.min(pos.seg, cum.length - 2));
  if (s < 0) return 0;
  return cum[s] + (cum[s + 1] - cum[s]) * Math.max(0, Math.min(1, pos.t));
}

/** Vị trí trên tuyến cách đầu tuyến d mét (kẹp vào hai đầu). */
export function locateAtDistance(cum: number[], d: number): RoutePos {
  const last = cum.length - 1;
  if (last < 1 || d <= 0) return { seg: 0, t: 0 };
  if (d >= cum[last]) return { seg: last - 1, t: 1 };
  let lo = 0;
  let hi = last - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cum[mid] <= d) lo = mid;
    else hi = mid - 1;
  }
  const len = cum[lo + 1] - cum[lo];
  return { seg: lo, t: len > 0 ? (d - cum[lo]) / len : 0 };
}

/** Biển giới hạn tốc độ đặt ở đầu một đoạn có giới hạn mới. */
export interface LimitSign extends SpeedLimit {
  /** Đoạn bắt đầu áp dụng giới hạn. */
  seg: number;
  lat: number;
  lng: number;
}

/**
 * Các chỗ giới hạn tốc độ thay đổi dọc tuyến: đầu mỗi vùng có số km/h khác vùng liền trước
 * (hoặc sau một quãng không có dữ liệu).
 */
export function limitSigns(route: SpeedRoute): LimitSign[] {
  const out: LimitSign[] = [];
  let prev: { kmh: number; toSeg: number } | null = null;
  for (const z of route.zones) {
    const continues = prev !== null && prev.toSeg === z.fromSeg - 1 && prev.kmh === z.kmh;
    if (!continues && route.geometry[z.fromSeg]) {
      const [lng, lat] = route.geometry[z.fromSeg];
      out.push({ seg: z.fromSeg, kmh: z.kmh, estimated: z.estimated, lat, lng });
    }
    prev = { kmh: z.kmh, toSeg: z.toSeg };
  }
  return out;
}

export interface UpcomingLimit extends SpeedLimit {
  /** Còn bao xa tới chỗ đổi giới hạn (m). */
  distanceM: number;
  /** Đoạn đặt biển (khoá để mỗi biển chỉ báo một lần). */
  seg: number;
}

/** Nhìn xa hơn khi chạy nhanh. */
export const upcomingLookaheadM = (speedKmh: number | null) => ((speedKmh ?? 0) >= 70 ? 800 : 400);

/**
 * Biển kế tiếp phía trước xe trong tầm lookaheadM mà khác giới hạn hiện tại.
 * signs phải sắp theo seg tăng dần (như limitSigns trả về).
 */
export function upcomingLimit(
  signs: LimitSign[],
  cum: number[],
  pos: RoutePos,
  current: SpeedLimit | null,
  lookaheadM: number,
): UpcomingLimit | null {
  const here = distanceAt(cum, pos);
  for (const s of signs) {
    if (s.seg <= pos.seg) continue;
    const d = cum[s.seg] - here;
    if (d > lookaheadM) return null;
    if (current && current.kmh === s.kmh) continue;
    return { kmh: s.kmh, estimated: s.estimated, distanceM: d, seg: s.seg };
  }
  return null;
}
