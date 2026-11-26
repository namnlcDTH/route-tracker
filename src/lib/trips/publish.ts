import 'server-only';
import type { TripRow } from '@/lib/db/mappers';
import { getProgress, getStops } from '@/lib/db/trips';
import { broadcastSnapshot } from '@/lib/realtime/broadcast';
import { buildViewerSnapshot } from '@/lib/viewer/snapshot';

/** Dựng lại snapshot từ CSDL và broadcast. `trip` phải là trạng thái mới nhất. */
export async function publishSnapshot(trip: TripRow): Promise<void> {
  const [stops, progress] = await Promise.all([getStops(trip.id), getProgress(trip.id)]);
  await broadcastSnapshot(trip.share_token, buildViewerSnapshot(trip, stops, progress));
}
