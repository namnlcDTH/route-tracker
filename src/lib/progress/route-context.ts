import type { RouteResult } from '@/lib/routing/types';

export interface RouteContext {
  route: RouteResult;
  /** cumDist[i] = quãng đường từ đầu tuyến tới toạ độ i */
  cumDist: number[];
  /** cumDur[i] = thời gian chạy từ đầu tuyến tới toạ độ i */
  cumDur: number[];
}

export function makeRouteContext(route: RouteResult): RouteContext {
  const n = route.segDistanceM.length;
  const cumDist = new Array<number>(n + 1);
  const cumDur = new Array<number>(n + 1);
  cumDist[0] = 0;
  cumDur[0] = 0;
  for (let i = 0; i < n; i++) {
    cumDist[i + 1] = cumDist[i] + route.segDistanceM[i];
    cumDur[i + 1] = cumDur[i] + route.segDurationS[i];
  }
  return { route, cumDist, cumDur };
}

/** Đoạn chứa vị trí cách đầu tuyến distanceM, và tỉ lệ đã đi trên đoạn đó. */
export function positionAlong(ctx: RouteContext, distanceM: number): { seg: number; frac: number } {
  const n = ctx.route.segDistanceM.length;
  if (n === 0) return { seg: 0, frac: 0 };
  if (Number.isNaN(distanceM)) distanceM = 0;
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.cumDist[mid] <= distanceM) lo = mid;
    else hi = mid - 1;
  }
  const len = ctx.route.segDistanceM[lo];
  const frac =
    len > 0
      ? Math.min(1, Math.max(0, (distanceM - ctx.cumDist[lo]) / len))
      : distanceM >= ctx.cumDist[lo + 1]
        ? 1
        : 0;
  return { seg: lo, frac };
}

/** Thời gian chạy (theo Mapbox) từ đầu tuyến tới vị trí cách đầu tuyến distanceM. */
export function durationAt(ctx: RouteContext, distanceM: number): number {
  const { seg, frac } = positionAlong(ctx, distanceM);
  return ctx.cumDur[seg] + frac * (ctx.route.segDurationS[seg] ?? 0);
}
