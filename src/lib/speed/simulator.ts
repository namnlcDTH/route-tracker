import { haversineM } from '@/lib/geo';
import type { LatLng, LngLat } from '@/lib/types';

export function cumulativeDistances(geometry: LngLat[]): number[] {
  const cum = [0];
  for (let i = 1; i < geometry.length; i++) {
    const a = geometry[i - 1];
    const b = geometry[i];
    cum.push(cum[i - 1] + haversineM({ lat: a[1], lng: a[0] }, { lat: b[1], lng: b[0] }));
  }
  return cum;
}

/** Vị trí cách đầu tuyến distanceM (kẹp vào [0, tổng]). cum = cumulativeDistances(geometry). */
export function pointAtDistance(geometry: LngLat[], cum: number[], distanceM: number): LatLng {
  const last = geometry.length - 1;
  if (distanceM <= 0 || last <= 0) return { lat: geometry[0][1], lng: geometry[0][0] };
  if (distanceM >= cum[last]) return { lat: geometry[last][1], lng: geometry[last][0] };
  let lo = 0;
  let hi = last - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cum[mid] <= distanceM) lo = mid;
    else hi = mid - 1;
  }
  const len = cum[lo + 1] - cum[lo];
  const f = len > 0 ? (distanceM - cum[lo]) / len : 0;
  const a = geometry[lo];
  const b = geometry[lo + 1];
  return { lat: a[1] + (b[1] - a[1]) * f, lng: a[0] + (b[0] - a[0]) * f };
}
