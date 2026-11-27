import 'server-only';
import { isShareToken } from '@/lib/share-token';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import type { RouteResult } from '@/lib/routing/types';
import type { PositionRow, ProgressRow, StopRow, TripMeta, TripRow } from './mappers';

export type { TripMeta } from './mappers';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Result<T> = { data: T | null; error: { message: string } | null };
function must<T>(r: Result<T>): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}
const db = () => createSupabaseAdmin();

/** Mọi cột trừ `route` (1–2 MB): route chỉ đọc qua getTripRoute / route-cache. */
const TRIP_META_COLUMNS =
  'id,owner_id,title,source_url,status,share_token,planned_start_at,started_at,finished_at,total_distance_m,total_duration_s,created_at';

export type TripListItem = Pick<TripRow, 'id' | 'title' | 'status' | 'created_at' | 'started_at' | 'total_distance_m' | 'total_duration_s'>;
export type NewTripRow = Pick<
  TripRow,
  'owner_id' | 'title' | 'source_url' | 'planned_start_at' | 'share_token' | 'route' | 'total_distance_m' | 'total_duration_s'
>;
export type NewStopRow = Pick<StopRow, 'seq' | 'name' | 'lat' | 'lng' | 'planned_dwell_min' | 'route_index'>;

export async function listTrips(ownerId: string): Promise<TripListItem[]> {
  const rows = must<TripListItem[]>(
    await db()
      .from('trips')
      .select('id,title,status,created_at,started_at,total_distance_m,total_duration_s')
      .eq('owner_id', ownerId)
      .order('created_at', { ascending: false }),
  );
  return rows ?? [];
}

/** Số chuyến user đã tạo kể từ `sinceIso` (để giới hạn số lần gọi Mapbox mỗi ngày). */
export async function countTripsCreatedSince(ownerId: string, sinceIso: string): Promise<number> {
  const { count, error } = await db()
    .from('trips')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', ownerId)
    .gte('created_at', sinceIso);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function getOwnedTrip(ownerId: string, tripId: string): Promise<TripMeta | null> {
  if (!UUID_RE.test(tripId)) return null;
  return must<TripMeta | null>(
    await db().from('trips').select(TRIP_META_COLUMNS).eq('id', tripId).eq('owner_id', ownerId).maybeSingle(),
  );
}

export async function getTripByToken(token: string): Promise<TripMeta | null> {
  if (!isShareToken(token)) return null;
  return must<TripMeta | null>(
    await db().from('trips').select(TRIP_META_COLUMNS).eq('share_token', token).maybeSingle(),
  );
}

/** Tuyến của chuyến (bất biến sau khi tạo). Không kiểm tra quyền: gọi sau khi đã có TripMeta hợp lệ. */
export async function getTripRoute(tripId: string): Promise<RouteResult> {
  const row = must<{ route: RouteResult } | null>(
    await db().from('trips').select('route').eq('id', tripId).maybeSingle(),
  );
  if (!row) throw new Error(`Trip ${tripId} not found`);
  return row.route;
}

export async function getStops(tripId: string): Promise<StopRow[]> {
  return must<StopRow[]>(await db().from('stops').select('*').eq('trip_id', tripId).order('seq')) ?? [];
}

export async function getProgress(tripId: string): Promise<ProgressRow | null> {
  return must<ProgressRow | null>(await db().from('trip_progress').select('*').eq('trip_id', tripId).maybeSingle());
}

export async function insertTrip(trip: NewTripRow, stops: NewStopRow[]): Promise<string> {
  const created = must<{ id: string }>(await db().from('trips').insert(trip).select('id').single());
  const { error } = await db()
    .from('stops')
    .insert(stops.map((s) => ({ ...s, trip_id: created.id })));
  if (error) {
    const cleanup = await db().from('trips').delete().eq('id', created.id);
    throw new Error(
      cleanup.error ? `${error.message} (cleanup of trip ${created.id} also failed: ${cleanup.error.message})` : error.message,
    );
  }
  return created.id;
}

/** planned → active. Trả false nếu chuyến không còn ở trạng thái planned. */
export async function markTripStarted(tripId: string, startedAt: string, progress: ProgressRow): Promise<boolean> {
  // Khởi tạo trước, lật trạng thái sau cùng: lỗi giữa chừng không để lại chuyến "active" chưa khởi tạo.
  must(await db().from('stops').update({ arrived_at: startedAt }).eq('trip_id', tripId).eq('seq', 0));
  must(await db().from('trip_progress').upsert(progress));
  const updated = must<{ id: string }[]>(
    await db()
      .from('trips')
      .update({ status: 'active', started_at: startedAt })
      .eq('id', tripId)
      .eq('status', 'planned')
      .select('id'),
  );
  return !!updated?.length;
}

/** active → finished, xoá toàn bộ positions và vị trí cuối trong trip_progress. Trả false nếu chuyến không đang chạy. */
export async function markTripFinished(tripId: string, finishedAt: string): Promise<boolean> {
  must(
    await db()
      .from('trips')
      .update({ status: 'finished', finished_at: finishedAt })
      .eq('id', tripId)
      .eq('status', 'active')
      .select('id'),
  );
  // Retry-safe: xoá positions bất cứ khi nào chuyến đã finished (kể cả khi đã finished từ lần gọi trước).
  const trip = must<{ status: string } | null>(
    await db().from('trips').select('status').eq('id', tripId).maybeSingle(),
  );
  if (trip?.status !== 'finished') return false;
  must(await db().from('positions').delete().eq('trip_id', tripId));
  // Riêng tư: không giữ vị trí cuối sau khi kết thúc (giữ quãng đã đi / last_fix_at cho tóm tắt).
  must(
    await db()
      .from('trip_progress')
      .update({ lat: null, lng: null, speed_kmh: null, heading: null })
      .eq('trip_id', tripId),
  );
  return true;
}

export async function setShareToken(tripId: string, token: string): Promise<void> {
  must(await db().from('trips').update({ share_token: token }).eq('id', tripId));
}

/**
 * Ghi một lô GPS nguyên tử (khoá dòng trips). Trả false nếu chuyến không còn active
 * hoặc lô cũ hơn tiến độ đã lưu (không ghi gì).
 */
export async function applyPositionBatch(
  tripId: string,
  positions: PositionRow[],
  progress: ProgressRow,
  changedStops: Pick<StopRow, 'id' | 'arrived_at' | 'departed_at'>[],
): Promise<boolean> {
  const { data, error } = await db().rpc('apply_position_batch', {
    p_trip: tripId,
    p_positions: positions,
    p_progress: progress,
    p_stops: changedStops.map((s) => ({ id: s.id, arrived_at: s.arrived_at, departed_at: s.departed_at })),
  });
  if (error) throw new Error(error.message);
  return data === true;
}
