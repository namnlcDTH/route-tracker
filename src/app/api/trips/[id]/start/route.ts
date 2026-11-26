import { after } from 'next/server';
import { notifyTripStarted } from '@/lib/push/notify';
import { guardOwnedTrip } from '@/lib/auth/trip-guard';
import { toProgressRow } from '@/lib/db/mappers';
import { markTripStarted } from '@/lib/db/trips';
import { errorJson, json } from '@/lib/http';
import { initialProgress } from '@/lib/progress/types';
import { publishSnapshot } from '@/lib/trips/publish';

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await guardOwnedTrip(id);
  if (!g.ok) return g.response;
  if (g.trip.status !== 'planned') return errorJson(409, 'Chuyến đã bắt đầu hoặc đã kết thúc.');

  const now = new Date().toISOString();
  const started = await markTripStarted(id, now, toProgressRow(id, initialProgress(), now));
  if (!started) return errorJson(409, 'Chuyến đã bắt đầu hoặc đã kết thúc.');

  const snapshotTrip = { ...g.trip, status: 'active' as const, started_at: now };
  after(() => publishSnapshot(snapshotTrip));
  after(() => notifyTripStarted(snapshotTrip, now));
  return json({ ok: true, startedAt: now });
}
