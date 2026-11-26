import type { LatLng, LngLat } from '@/lib/types';

export interface RouteResult {
  /** [lng, lat] toàn tuyến */
  geometry: LngLat[];
  /** độ dài từng đoạn giữa 2 toạ độ liên tiếp (length = geometry.length - 1) */
  segDistanceM: number[];
  segDurationS: number[];
  /** null = không có dữ liệu */
  segMaxspeedKmh: (number | null)[];
  /** chỉ số toạ độ kết thúc mỗi chặng (stop i → i+1) */
  legEndIndex: number[];
  totalDistanceM: number;
  totalDurationS: number;
}

export interface RoutingProvider {
  route(stops: LatLng[]): Promise<RouteResult>;
}

export class RoutingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RoutingError';
  }
}
