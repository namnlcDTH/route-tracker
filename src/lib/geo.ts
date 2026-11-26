import type { LatLng, LngLat } from './types';

const EARTH_R = 6_371_008.8;
const RAD = Math.PI / 180;

export function haversineM(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLng = (b.lng - a.lng) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Chiếu p lên đoạn a→b trong hệ phẳng cục bộ (equirectangular quanh p).
 * Sai số không đáng kể với đoạn ngắn (< vài km).
 */
export function projectOnSegment(p: LatLng, a: LngLat, b: LngLat): { t: number; distanceM: number } {
  const k = RAD * EARTH_R;
  const cos = Math.cos(p.lat * RAD);
  const ax = (a[0] - p.lng) * cos * k;
  const ay = (a[1] - p.lat) * k;
  const bx = (b[0] - p.lng) * cos * k;
  const by = (b[1] - p.lat) * k;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : -(ax * dx + ay * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return { t, distanceM: Math.hypot(ax + t * dx, ay + t * dy) };
}

export interface SegmentHit {
  segIndex: number;
  t: number;
  distanceM: number;
}

/** Tìm đoạn gần p nhất trong [from, to] (chỉ số đoạn, tự kẹp vào biên). */
export function nearestSegment(p: LatLng, geometry: LngLat[], from: number, to: number): SegmentHit {
  if (geometry.length < 2) throw new Error('nearestSegment: geometry cần ít nhất 2 điểm');
  const last = geometry.length - 2;
  const lo = Math.max(0, Math.min(from, last));
  const hi = Math.max(lo, Math.min(to, last));
  let best: SegmentHit = { segIndex: lo, t: 0, distanceM: Number.POSITIVE_INFINITY };
  for (let i = lo; i <= hi; i++) {
    const r = projectOnSegment(p, geometry[i], geometry[i + 1]);
    if (r.distanceM < best.distanceM) best = { segIndex: i, ...r };
  }
  return best;
}
