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
  if (state.nextStopSeq === null || state.nextStopSeq < 0) return out;
  const now = Date.parse(nowIso);
  if (!Number.isFinite(now)) return out;
  const tNow = durationAt(ctx, state.distanceDoneM);

  let extraS = 0;
  const cur = state.currentStopSeq !== null ? stops[state.currentStopSeq] : undefined;
  if (cur) {
    const arrived = cur.arrivedAt ? Date.parse(cur.arrivedAt) : NaN;
    const stayedS = Number.isFinite(arrived) ? (now - arrived) / 1000 : 0;
    extraS += Math.max(0, cur.plannedDwellMin * 60 - stayedS);
  }

  for (let s = state.nextStopSeq; s < stops.length; s++) {
    const travelS = Math.max(0, ctx.cumDur[stops[s].routeIndex] - tNow);
    out[s] = new Date(now + (travelS + extraS) * 1000).toISOString();
    if (s < stops.length - 1) extraS += stops[s].plannedDwellMin * 60;
  }
  return out;
}
