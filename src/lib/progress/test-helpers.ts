import { haversineM } from '@/lib/geo';
import type { RouteResult } from '@/lib/routing/types';
import type { LngLat } from '@/lib/types';
import type { PositionInput, StopState } from './types';

export const START = '2026-12-01T00:00:00.000Z';
export const at = (sec: number) => new Date(Date.parse(START) + sec * 1000).toISOString();

export function makeLineRoute(): RouteResult {
  const geometry: LngLat[] = Array.from({ length: 11 }, (_, i) => [106 + i * 0.01, 10]);
  const segDistanceM = geometry
    .slice(1)
    .map((c, i) => haversineM({ lat: geometry[i][1], lng: geometry[i][0] }, { lat: c[1], lng: c[0] }));
  const segDurationS = segDistanceM.map((d) => d / 20);
  return {
    geometry,
    segDistanceM,
    segDurationS,
    segMaxspeedKmh: segDistanceM.map(() => null),
    legEndIndex: [5, 10],
    totalDistanceM: segDistanceM.reduce((a, b) => a + b, 0),
    totalDurationS: segDurationS.reduce((a, b) => a + b, 0),
  };
}

/** Độ dài một đoạn của tuyến test (m) */
export const SEG = makeLineRoute().segDistanceM[0];

export function makeStops(): StopState[] {
  return [
    { seq: 0, lat: 10, lng: 106.0, plannedDwellMin: 0, routeIndex: 0, arrivedAt: START, departedAt: null },
    { seq: 1, lat: 10, lng: 106.05, plannedDwellMin: 15, routeIndex: 5, arrivedAt: null, departedAt: null },
    { seq: 2, lat: 10, lng: 106.1, plannedDwellMin: 0, routeIndex: 10, arrivedAt: null, departedAt: null },
  ];
}

export function pt(lng: number, sec: number, extra: Partial<PositionInput> = {}): PositionInput {
  return { lat: 10, lng, speedMps: 20, heading: 90, accuracyM: 10, recordedAt: at(sec), ...extra };
}
