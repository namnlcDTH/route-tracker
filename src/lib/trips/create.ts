import 'server-only';
import { insertTrip } from '@/lib/db/trips';
import { stopRouteIndices } from '@/lib/routing/stop-index';
import type { RoutingProvider } from '@/lib/routing/types';
import { newShareToken } from '@/lib/share-token';
import type { CreateTripInput } from '@/lib/validation';

/** Gọi routing trước; lỗi routing thì không ghi gì vào CSDL (không có chuyến thiếu route). */
export async function createTrip(ownerId: string, input: CreateTripInput, provider: RoutingProvider): Promise<string> {
  const route = await provider.route(input.stops);
  const idx = stopRouteIndices(route);
  return insertTrip(
    {
      owner_id: ownerId,
      title: input.title,
      source_url: input.sourceUrl ?? null,
      planned_start_at: input.plannedStartAt ?? null,
      share_token: newShareToken(),
      route,
      total_distance_m: Math.round(route.totalDistanceM),
      total_duration_s: Math.round(route.totalDurationS),
    },
    input.stops.map((s, i) => ({
      seq: i,
      name: s.name,
      lat: s.lat,
      lng: s.lng,
      planned_dwell_min: s.plannedDwellMin,
      route_index: idx[i],
    })),
  );
}
