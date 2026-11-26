import 'server-only';
import type { TripMeta } from '@/lib/db/mappers';
import { getProgress, getStops } from '@/lib/db/trips';
import { broadcastSnapshot } from '@/lib/realtime/broadcast';
import { getRouteContext } from '@/lib/trips/route-cache';
import { buildViewerSnapshot } from '@/lib/viewer/snapshot';

/** Dựng lại snapshot từ CSDL và broadcast. `trip` phải là trạng thái mới nhất. */
export async function publishSnapshot(trip: TripMeta): Promise<void> {
  const [stops, progress, ctx] = await Promise.all([
    getStops(trip.id),
    getProgress(trip.id),
    trip.status === 'active' ? getRouteContext(trip.id) : null,
  ]);
  await broadcastSnapshot(trip.share_token, buildViewerSnapshot(trip, stops, progress, ctx));
}
