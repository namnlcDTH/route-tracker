import type { AcceptedPosition, ProgressState, StopState } from '@/lib/progress/types';
import type { RouteResult } from '@/lib/routing/types';

export type TripStatus = 'planned' | 'active' | 'finished';

export interface TripRow {
  id: string;
  owner_id: string;
  title: string;
  source_url: string | null;
  status: TripStatus;
  share_token: string;
  planned_start_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  route: RouteResult;
  total_distance_m: number;
  total_duration_s: number;
  created_at: string;
}

/** Thông tin chuyến không kèm `route` (jsonb lớn): dùng cho mọi request thường xuyên. */
export type TripMeta = Omit<TripRow, 'route'>;

export interface StopRow {
  id: string;
  trip_id: string;
  seq: number;
  name: string;
  lat: number;
  lng: number;
  planned_dwell_min: number;
  route_index: number;
  arrived_at: string | null;
  departed_at: string | null;
}

export interface ProgressRow {
  trip_id: string;
  lat: number | null;
  lng: number | null;
  speed_kmh: number | null;
  heading: number | null;
  last_fix_at: string | null;
  distance_done_m: number;
  current_stop_seq: number | null;
  next_stop_seq: number | null;
  off_route: boolean;
  off_route_streak: number;
  eta_next_at: string | null;
  eta_final_at: string | null;
  updated_at: string;
}

export interface PositionRow {
  trip_id: string;
  lat: number;
  lng: number;
  speed_kmh: number | null;
  heading: number | null;
  accuracy_m: number | null;
  recorded_at: string;
}

export function toStopState(r: StopRow): StopState {
  return {
    seq: r.seq,
    lat: r.lat,
    lng: r.lng,
    plannedDwellMin: r.planned_dwell_min,
    routeIndex: r.route_index,
    arrivedAt: r.arrived_at,
    departedAt: r.departed_at,
  };
}

export function toProgressState(r: ProgressRow): ProgressState {
  return {
    lat: r.lat,
    lng: r.lng,
    speedKmh: r.speed_kmh,
    heading: r.heading,
    lastFixAt: r.last_fix_at,
    distanceDoneM: r.distance_done_m,
    currentStopSeq: r.current_stop_seq,
    nextStopSeq: r.next_stop_seq,
    offRoute: r.off_route,
    offRouteStreak: r.off_route_streak,
    etaNextAt: r.eta_next_at,
    etaFinalAt: r.eta_final_at,
  };
}

export function toProgressRow(tripId: string, s: ProgressState, updatedAt: string): ProgressRow {
  return {
    trip_id: tripId,
    lat: s.lat,
    lng: s.lng,
    speed_kmh: s.speedKmh,
    heading: s.heading,
    last_fix_at: s.lastFixAt,
    distance_done_m: Math.round(s.distanceDoneM),
    current_stop_seq: s.currentStopSeq,
    next_stop_seq: s.nextStopSeq,
    off_route: s.offRoute,
    off_route_streak: s.offRouteStreak,
    eta_next_at: s.etaNextAt,
    eta_final_at: s.etaFinalAt,
    updated_at: updatedAt,
  };
}

export function toPositionRows(tripId: string, accepted: AcceptedPosition[]): PositionRow[] {
  return accepted.map((p) => ({
    trip_id: tripId,
    lat: p.lat,
    lng: p.lng,
    speed_kmh: p.speedKmh,
    heading: p.heading,
    accuracy_m: p.accuracyM,
    recorded_at: p.recordedAt,
  }));
}
