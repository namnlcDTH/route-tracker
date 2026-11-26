import type { Maneuver, RoadClass, RouteResult } from '@/lib/routing/types';
import type { LngLat } from '@/lib/types';

export interface SpeedLimit {
  kmh: number;
  /** true = suy ra từ loại đường (tham khảo), false = biển OSM */
  estimated: boolean;
}

export interface SpeedZone extends SpeedLimit {
  /** chỉ số đoạn đầu và cuối (bao gồm) */
  fromSeg: number;
  toSeg: number;
}

/** Dữ liệu tối thiểu trang tài xế cần để tra giới hạn tốc độ và dẫn đường. */
export interface SpeedRoute {
  geometry: LngLat[];
  zones: SpeedZone[];
  /** chỉ dẫn từng chỗ rẽ (thiếu ở chuyến cũ) */
  maneuvers?: Maneuver[];
  /** tên điểm dừng theo seq */
  stopNames?: string[];
}

/** Mặc định xe con ngoài khu dân cư (TT 38/2024/TT-BGTVT), chọn mức thận trọng. */
export const DEFAULT_LIMIT_KMH: Record<RoadClass, number | null> = {
  motorway: 90,
  trunk: 80,
  primary: 80,
  secondary: null,
  other: null,
};

export function segmentLimit(route: RouteResult, seg: number): SpeedLimit | null {
  const real = route.segMaxspeedKmh[seg];
  if (real != null) return { kmh: real, estimated: false };
  const cls = route.segRoadClass?.[seg] ?? null;
  const def = cls ? DEFAULT_LIMIT_KMH[cls] : null;
  return def == null ? null : { kmh: def, estimated: true };
}

export function buildSpeedZones(route: RouteResult): SpeedZone[] {
  const zones: SpeedZone[] = [];
  for (let i = 0; i < route.segDistanceM.length; i++) {
    const l = segmentLimit(route, i);
    if (!l) continue;
    const last = zones[zones.length - 1];
    if (last && last.toSeg === i - 1 && last.kmh === l.kmh && last.estimated === l.estimated) last.toSeg = i;
    else zones.push({ fromSeg: i, toSeg: i, kmh: l.kmh, estimated: l.estimated });
  }
  return zones;
}

/** Giới hạn của đoạn seg (tìm nhị phân trên zones đã sắp theo fromSeg). */
export function zoneAt(zones: SpeedZone[], seg: number): SpeedLimit | null {
  let lo = 0;
  let hi = zones.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (zones[mid].fromSeg <= seg) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  if (found < 0 || seg > zones[found].toSeg) return null;
  return { kmh: zones[found].kmh, estimated: zones[found].estimated };
}

/** stopNames: tên điểm dừng theo seq, để thẻ chỉ đường ghi "Đến điểm dừng 2: …". */
export function toSpeedRoute(route: RouteResult, stopNames?: string[]): SpeedRoute {
  return {
    geometry: route.geometry,
    zones: buildSpeedZones(route),
    ...(route.maneuvers ? { maneuvers: route.maneuvers } : {}),
    ...(stopNames ? { stopNames } : {}),
  };
}

const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

/** Làm tròn toạ độ 5 chữ số thập phân (~1 m) để giảm kích thước payload gửi xuống client. */
export function compactSpeedRoute(route: SpeedRoute): SpeedRoute {
  return { ...route, geometry: route.geometry.map(([lng, lat]) => [round5(lng), round5(lat)] as LngLat) };
}
