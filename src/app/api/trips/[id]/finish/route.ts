import { after } from 'next/server';
import { notifyTripFinished } from '@/lib/push/notify';
import { guardOwnedTrip } from '@/lib/auth/trip-guard';
import { markTripFinished } from '@/lib/db/trips';
import { errorJson, json } from '@/lib/http';
import { publishSnapshot } from '@/lib/trips/publish';

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await guardOwnedTrip(id);
  if (!g.ok) return g.response;
  // Gọi lại khi đã finished vẫn hợp lệ: markTripFinished dọn positions còn sót (retry-safe).
  if (g.trip.status === 'planned') return errorJson(409, 'Chuyến chưa bắt đầu.');

  const now = new Date().toISOString();
  const finished = await markTripFinished(id, now);
  if (!finished) return errorJson(409, 'Chuyến chưa bắt đầu.');

  const finishedAt = new Date(g.trip.finished_at ?? now).toISOString();
  const snapshotTrip = { ...g.trip, status: 'finished' as const, finished_at: finishedAt };
  after(() => publishSnapshot(snapshotTrip));
  after(() => notifyTripFinished(snapshotTrip, finishedAt));
  return json({ ok: true, finishedAt });
}
