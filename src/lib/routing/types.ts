import type { LatLng, LngLat } from '@/lib/types';

export type RoadClass = 'motorway' | 'trunk' | 'primary' | 'secondary' | 'other';

export type ManeuverType =
  | 'depart'
  | 'turn'
  | 'continue'
  | 'merge'
  | 'on_ramp'
  | 'off_ramp'
  | 'fork'
  | 'end_of_road'
  | 'roundabout'
  | 'exit_roundabout'
  | 'new_name'
  | 'notification'
  | 'uturn'
  | 'arrive_stop'
  | 'arrive_final';

export type ManeuverModifier =
  | 'uturn'
  | 'sharp right'
  | 'right'
  | 'slight right'
  | 'straight'
  | 'slight left'
  | 'left'
  | 'sharp left';

export interface Lane {
  /** Hướng của làn theo Mapbox: 'left', 'straight', 'right', 'slight right'… */
  indications: string[];
  /** Làn đi được cho thao tác sắp tới. */
  valid: boolean;
}

/** Một thao tác dẫn đường (chỗ rẽ, nhập làn, đến điểm dừng…). */
export interface Maneuver {
  /** Chỉ số toạ độ trên geometry nơi diễn ra thao tác. */
  at: number;
  type: ManeuverType;
  modifier?: ManeuverModifier;
  /** Lối ra vòng xuyến (1 = lối đầu tiên). */
  exit?: number;
  /** Tên (hoặc số hiệu) đường sau thao tác; có thể rỗng. */
  name: string;
  /** arrive_*: thứ tự điểm dừng đến. */
  stopSeq?: number;
  /** Làn đường khi tới gần thao tác, nếu Mapbox có. */
  lanes?: Lane[];
}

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
  /** loại đường từng đoạn (GĐ2); thiếu ở chuyến tạo trước GĐ2 */
  segRoadClass?: (RoadClass | null)[];
  /** chỉ dẫn từng chỗ rẽ; thiếu ở chuyến tạo trước khi có dẫn đường */
  maneuvers?: Maneuver[];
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
