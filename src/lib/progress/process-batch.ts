import { haversineM, nearestSegment } from '@/lib/geo';
import { computeStopEtas } from './eta';
import { positionAlong, type RouteContext } from './route-context';
import {
  THRESHOLDS as T,
  type AcceptedPosition,
  type BatchResult,
  type PositionInput,
  type ProgressState,
  type StopState,
} from './types';

export function processBatch(
  ctx: RouteContext,
  stopsIn: StopState[],
  stateIn: ProgressState,
  points: PositionInput[],
  opts: { maxRecordedAt?: string; minRecordedAt?: string } = {},
): BatchResult {
  const maxT = opts.maxRecordedAt !== undefined ? Date.parse(opts.maxRecordedAt) : Number.POSITIVE_INFINITY;
  const minT = opts.minRecordedAt !== undefined ? Date.parse(opts.minRecordedAt) : Number.NEGATIVE_INFINITY;
  const stops = stopsIn.map((s) => ({ ...s }));
  let state: ProgressState = { ...stateIn };
  const accepted: AcceptedPosition[] = [];
  const changed = new Set<number>();
  const nextAfter = (seq: number) => (seq + 1 < stops.length ? seq + 1 : null);

  const sorted = [...points].sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));

  for (const p of sorted) {
    const t = Date.parse(p.recordedAt);
    if (t > maxT || t < minT) continue;
    if (state.lastFixAt && t <= Date.parse(state.lastFixAt)) continue;
    // 1. Lọc
    if (p.accuracyM !== null && p.accuracyM > T.maxAccuracyM) continue;

    // 2. Tốc độ
    let speedKmh = p.speedMps !== null ? p.speedMps * 3.6 : null;
    if (speedKmh === null && state.lat !== null && state.lng !== null && state.lastFixAt) {
      const dt = (t - Date.parse(state.lastFixAt)) / 1000;
      if (dt > 0) speedKmh = (haversineM({ lat: state.lat, lng: state.lng }, p) / dt) * 3.6;
    }

    // 3. Chiếu lên tuyến trong cửa sổ quanh vị trí đã đạt
    const { seg } = positionAlong(ctx, state.distanceDoneM);
    let aheadTo = ctx.route.segDistanceM.length - 1;
    if (state.lastFixAt) {
      const dtS = (t - Date.parse(state.lastFixAt)) / 1000;
      const aheadM = Math.max(T.minAheadM, dtS * T.maxSpeedMps + 2 * (p.accuracyM ?? 50));
      aheadTo = Math.min(aheadTo, positionAlong(ctx, state.distanceDoneM + aheadM).seg + 1);
    }
    const hit = nearestSegment(p, ctx.route.geometry, seg - T.windowBack, aheadTo);
    const along = ctx.cumDist[hit.segIndex] + hit.t * ctx.route.segDistanceM[hit.segIndex];
    const distanceDoneM = Math.max(state.distanceDoneM, along);

    // 4. Lệch tuyến
    let { offRoute, offRouteStreak } = state;
    if (hit.distanceM > T.offRouteM) {
      offRouteStreak += 1;
      if (offRouteStreak >= T.offRouteStreak) offRoute = true;
    } else {
      offRouteStreak = 0;
      if (hit.distanceM < T.backOnRouteM) offRoute = false;
    }

    // 5. Đến / rời / bỏ qua điểm dừng
    let { currentStopSeq, nextStopSeq } = state;
    if (currentStopSeq !== null) {
      const cur = stops[currentStopSeq];
      if (haversineM(p, cur) - (p.accuracyM ?? 0) > T.departM) {
        cur.departedAt = p.recordedAt;
        changed.add(cur.seq);
        currentStopSeq = null;
      }
    } else {
      while (nextStopSeq !== null) {
        const nxt = stops[nextStopSeq];
        if (
          haversineM(p, nxt) <= T.arriveM &&
          Math.abs(distanceDoneM - ctx.cumDist[nxt.routeIndex]) <= T.arriveAlongM
        ) {
          nxt.arrivedAt = p.recordedAt;
          changed.add(nxt.seq);
          currentStopSeq = nxt.seq;
          nextStopSeq = nextAfter(nxt.seq);
          break;
        }
        if (distanceDoneM > ctx.cumDist[nxt.routeIndex] + T.skipPastM) {
          nextStopSeq = nextAfter(nxt.seq);
          continue;
        }
        break;
      }
    }

    state = {
      lat: p.lat,
      lng: p.lng,
      speedKmh,
      heading: p.heading,
      lastFixAt: p.recordedAt,
      distanceDoneM,
      currentStopSeq,
      nextStopSeq,
      offRoute,
      offRouteStreak,
      etaNextAt: null,
      etaFinalAt: null,
    };
    accepted.push({
      lat: p.lat,
      lng: p.lng,
      speedKmh,
      heading: p.heading,
      accuracyM: p.accuracyM,
      recordedAt: p.recordedAt,
    });
  }

  // 6. ETA tại thời điểm GPS cuối cùng
  if (accepted.length > 0 && state.lastFixAt) {
    const etas = computeStopEtas(ctx, stops, state, state.lastFixAt);
    const last = stops.length - 1;
    state.etaNextAt = state.nextStopSeq !== null ? (etas[state.nextStopSeq] ?? null) : null;
    state.etaFinalAt = etas[last] ?? stops[last].arrivedAt;
  }

  return { state, stops, accepted, changedStopSeqs: [...changed].sort((a, b) => a - b) };
}
