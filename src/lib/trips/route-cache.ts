import 'server-only';
import { getTripRoute } from '@/lib/db/trips';
import { simplifyLine } from '@/lib/geo-simplify';
import { makeRouteContext, type RouteContext } from '@/lib/progress/route-context';
import { stopRouteIndices } from '@/lib/routing/stop-index';
import type { LngLat } from '@/lib/types';
import { Lru } from './lru';

/** Ngưỡng đơn giản hoá geometry gửi cho trang người thân (m). */
export const VIEWER_TOLERANCE_M = 15;
const MAX_ENTRIES = 20;

interface Entry {
  ctx: RouteContext;
  viewerGeometry?: LngLat[];
}

// Tuyến bất biến sau khi tạo chuyến → cache theo trip id trong tiến trình (mỗi instance serverless tự có).
// Lưu Promise để các request đồng thời chỉ đọc CSDL một lần.
const cache = new Lru<string, Promise<Entry>>(MAX_ENTRIES);

function load(tripId: string): Promise<Entry> {
  const hit = cache.get(tripId);
  if (hit) return hit;
  const p = getTripRoute(tripId).then((route) => ({ ctx: makeRouteContext(route) }));
  cache.set(tripId, p);
  p.catch(() => {
    // Không cache lỗi (nếu vẫn là promise này)
    if (cache.get(tripId) === p) cache.delete(tripId);
  });
  return p;
}

export async function getRouteContext(tripId: string): Promise<RouteContext> {
  return (await load(tripId)).ctx;
}

/** Geometry đã đơn giản hoá cho trang người thân, luôn giữ toạ độ các điểm dừng. */
export async function getViewerGeometry(tripId: string): Promise<LngLat[]> {
  const entry = await load(tripId);
  if (!entry.viewerGeometry) {
    const { route } = entry.ctx;
    entry.viewerGeometry = simplifyLine(route.geometry, VIEWER_TOLERANCE_M, stopRouteIndices(route));
  }
  return entry.viewerGeometry;
}
