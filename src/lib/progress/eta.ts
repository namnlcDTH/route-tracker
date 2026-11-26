import { durationAt, type RouteContext } from './route-context';
import type { ProgressState, StopState } from './types';

/** ETA (ISO) cho mọi điểm dừng từ nextStopSeq trở đi, tính tại thời điểm nowIso. */
export function computeStopEtas(
  ctx: RouteContext,
  stops: StopState[],
  state: ProgressState,
  nowIso: string,
): Record<number, string> {
  const out: Record<number, string> = {};
  if (state.nextStopSeq === null) return out;
  const now = Date.parse(nowIso);
  const tNow = durationAt(ctx, state.distanceDoneM);

  let extraS = 0;
  if (state.currentStopSeq !== null) {
    const cur = stops[state.currentStopSeq];
    const stayedS = cur.arrivedAt ? (now - Date.parse(cur.arrivedAt)) / 1000 : 0;
    extraS += Math.max(0, cur.plannedDwellMin * 60 - stayedS);
  }

  for (let s = state.nextStopSeq; s < stops.length; s++) {
    const travelS = Math.max(0, ctx.cumDur[stops[s].routeIndex] - tNow);
    out[s] = new Date(now + (travelS + extraS) * 1000).toISOString();
    if (s < stops.length - 1) extraS += stops[s].plannedDwellMin * 60;
  }
  return out;
}
