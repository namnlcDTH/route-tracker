import type { PositionsResponse } from '@/lib/api-types';
import { guardOwnedTrip } from '@/lib/auth/trip-guard';
import { toPositionRows, toProgressRow, toProgressState, toStopState } from '@/lib/db/mappers';
import { getProgress, getStops, saveBatch } from '@/lib/db/trips';
import { errorJson, invalid, json, readJson } from '@/lib/http';
import { processBatch } from '@/lib/progress/process-batch';
import { makeRouteContext } from '@/lib/progress/route-context';
import { initialProgress } from '@/lib/progress/types';
import { broadcastSnapshot } from '@/lib/realtime/broadcast';
import { positionsBody } from '@/lib/validation';
import { buildViewerSnapshot } from '@/lib/viewer/snapshot';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await guardOwnedTrip(id);
  if (!g.ok) return g.response;
  if (g.trip.status !== 'active') return errorJson(409, 'Chuyến không ở trạng thái đang chạy.');

  const body = positionsBody.safeParse(await readJson(req));
  if (!body.success) return invalid(body.error);

  const [stopRows, progressRow] = await Promise.all([getStops(id), getProgress(id)]);
  const ctx = makeRouteContext(g.trip.route);
  const result = processBatch(
    ctx,
    stopRows.map(toStopState),
    progressRow ? toProgressState(progressRow) : initialProgress(),
    body.data.positions,
    // Bỏ điểm có giờ GPS ở tương lai (đồng hồ điện thoại sai) để không đóng băng lastFixAt
    { maxRecordedAt: new Date(Date.now() + 2 * 60_000).toISOString() },
  );

  if (result.accepted.length > 0) {
    const newProgress = toProgressRow(id, result.state, new Date().toISOString());
    const newStops = stopRows.map((r) => ({
      ...r,
      arrived_at: result.stops[r.seq].arrivedAt,
      departed_at: result.stops[r.seq].departedAt,
    }));
    await saveBatch(
      toPositionRows(id, result.accepted),
      newProgress,
      newStops.filter((s) => result.changedStopSeqs.includes(s.seq)),
    );
    await broadcastSnapshot(g.trip.share_token, buildViewerSnapshot(g.trip, newStops, newProgress));
  }

  const next = result.state.nextStopSeq;
  const response: PositionsResponse = {
    accepted: result.accepted.length,
    progress: result.state,
    nextStop:
      next === null
        ? null
        : {
            seq: next,
            name: stopRows[next].name,
            remainingM: Math.max(0, Math.round(ctx.cumDist[stopRows[next].route_index] - result.state.distanceDoneM)),
          },
    atFinalStop: result.state.currentStopSeq === stopRows.length - 1,
  };
  return json(response);
}
