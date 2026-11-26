import { after } from 'next/server';
import type { PositionsResponse } from '@/lib/api-types';
import { guardOwnedTrip } from '@/lib/auth/trip-guard';
import { toPositionRows, toProgressRow, toProgressState, toStopState } from '@/lib/db/mappers';
import { applyPositionBatch, getOwnedTrip, getProgress, getStops } from '@/lib/db/trips';
import { errorJson, invalid, json, readJson } from '@/lib/http';
import { detectBatchEvents } from '@/lib/push/events';
import { notifyTrip } from '@/lib/push/notify';
import { processBatch } from '@/lib/progress/process-batch';
import { initialProgress } from '@/lib/progress/types';
import { broadcastSnapshot } from '@/lib/realtime/broadcast';
import { getRouteContext } from '@/lib/trips/route-cache';
import { positionsBody } from '@/lib/validation';
import { buildViewerSnapshot } from '@/lib/viewer/snapshot';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await guardOwnedTrip(id);
  if (!g.ok) return g.response;
  if (g.trip.status !== 'active') return errorJson(409, 'Chuyến không ở trạng thái đang chạy.');

  const body = positionsBody.safeParse(await readJson(req));
  if (!body.success) return invalid(body.error);

  // Một RouteContext (từ cache) cho cả processBatch, remainingM và snapshot
  const [stopRows, progressRow, ctx] = await Promise.all([getStops(id), getProgress(id), getRouteContext(id)]);
  const result = processBatch(
    ctx,
    stopRows.map(toStopState),
    progressRow ? toProgressState(progressRow) : initialProgress(),
    body.data.positions,
    // Bỏ điểm có giờ GPS ở tương lai (đồng hồ điện thoại sai) để không đóng băng lastFixAt
    {
      maxRecordedAt: new Date(Date.now() + 2 * 60_000).toISOString(),
      // Bỏ điểm trước lúc bắt đầu chuyến (điểm cũ trong hàng đợi của lần chạy trước)
      minRecordedAt: g.trip.started_at ?? undefined,
    },
  );

  let stale = false;
  if (result.accepted.length > 0) {
    const newProgress = toProgressRow(id, result.state, new Date().toISOString());
    const newStops = stopRows.map((r) => ({
      ...r,
      arrived_at: result.stops[r.seq].arrivedAt,
      departed_at: result.stops[r.seq].departedAt,
    }));
    const applied = await applyPositionBatch(
      id,
      toPositionRows(id, result.accepted),
      newProgress,
      newStops.filter((s) => result.changedStopSeqs.includes(s.seq)),
    );
    if (!applied) {
      // Chuyến vừa kết thúc, hoặc lô đã cũ so với tiến độ đã lưu: không phát snapshot.
      const fresh = await getOwnedTrip(g.trip.owner_id, id);
      if (!fresh || fresh.status !== 'active') return errorJson(409, 'Chuyến không ở trạng thái đang chạy.');
      // Lô cũ: không ghi gì, báo cho client biết 0 điểm được nhận.
      stale = true;
    } else {
      const snapshot = buildViewerSnapshot(g.trip, newStops, newProgress, ctx);
      after(() => broadcastSnapshot(g.trip.share_token, snapshot));
      const events = detectBatchEvents(stopRows.map(toStopState), result.stops, result.state, {
        startedAt: g.trip.started_at,
      });
      if (events.length > 0) after(() => notifyTrip(g.trip, events));
    }
  }

  const next = result.state.nextStopSeq;
  const response: PositionsResponse = {
    accepted: stale ? 0 : result.accepted.length,
    ...(stale ? { stale: true } : {}),
    progress: result.state,
    nextStop:
      next === null || next >= stopRows.length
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
