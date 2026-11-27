import { nearestSegment, type SegmentHit } from '@/lib/geo';
import type { LatLng } from '@/lib/types';
import { zoneAt, type SpeedLimit, type SpeedRoute } from './zones';

export const LOOKUP = {
  /** xa tuyến hơn mức này thì không hiện biển */
  maxOffRouteM: 60,
  windowBack: 20,
  windowAhead: 400,
} as const;

export interface LimitReading {
  offRoute: boolean;
  limit: SpeedLimit | null;
  segIndex: number | null;
  /** vị trí trong đoạn đã khớp [0..1] */
  t: number | null;
}

export interface LimitTracker {
  update(p: LatLng): LimitReading;
}

const OFF: LimitReading = { offRoute: true, limit: null, segIndex: null, t: null };

export function createLimitTracker(route: SpeedRoute): LimitTracker {
  const lastSeg = route.geometry.length - 2;
  let last: number | null = null;
  return {
    update(p) {
      if (lastSeg < 0) return OFF;
      let hit: SegmentHit | null =
        last === null ? null : nearestSegment(p, route.geometry, last - LOOKUP.windowBack, last + LOOKUP.windowAhead);
      if (!hit || hit.distanceM > LOOKUP.maxOffRouteM) hit = nearestSegment(p, route.geometry, 0, lastSeg);
      if (hit.distanceM > LOOKUP.maxOffRouteM) return OFF;
      last = hit.segIndex;
      return { offRoute: false, limit: zoneAt(route.zones, hit.segIndex), segIndex: hit.segIndex, t: hit.t };
    },
  };
}
