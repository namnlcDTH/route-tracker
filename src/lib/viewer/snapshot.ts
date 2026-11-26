import { toProgressState, toStopState, type ProgressRow, type StopRow, type TripMeta, type TripStatus } from '@/lib/db/mappers';
import { computeStopEtas } from '@/lib/progress/eta';
import type { RouteContext } from '@/lib/progress/route-context';

export interface ViewerStop {
  seq: number;
  name: string;
  lat: number;
  lng: number;
  plannedDwellMin: number;
  arrivedAt: string | null;
  departedAt: string | null;
  etaAt: string | null;
}

export interface ViewerProgress {
  lat: number | null;
  lng: number | null;
  speedKmh: number | null;
  heading: number | null;
  lastFixAt: string | null;
  distanceDoneM: number;
  currentStopSeq: number | null;
  nextStopSeq: number | null;
  offRoute: boolean;
  etaNextAt: string | null;
  etaFinalAt: string | null;
}

/** Dữ liệu công khai cho trang người thân. Không chứa route geometry (gửi riêng một lần). */
export interface ViewerSnapshot {
  title: string;
  status: TripStatus;
  plannedStartAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  totalDistanceM: number;
  totalDurationS: number;
  stops: ViewerStop[];
  progress: ViewerProgress | null;
}

/**
 * `ctx` chỉ cần khi chuyến đang chạy (để tính ETA từng điểm); null → không có ETA từng điểm.
 * Người gọi lấy từ route-cache, chỉ khi `trip.status === 'active'`.
 */
export function buildViewerSnapshot(
  trip: TripMeta,
  stops: StopRow[],
  progress: ProgressRow | null,
  ctx: RouteContext | null,
): ViewerSnapshot {
  const base = {
    title: trip.title,
    status: trip.status,
    plannedStartAt: trip.planned_start_at,
    startedAt: trip.started_at,
    finishedAt: trip.finished_at,
    totalDistanceM: trip.total_distance_m,
    totalDurationS: trip.total_duration_s,
  };
  const viewerStops = (etas: Record<number, string>): ViewerStop[] =>
    stops.map((s) => ({
      seq: s.seq,
      name: s.name,
      lat: s.lat,
      lng: s.lng,
      plannedDwellMin: s.planned_dwell_min,
      arrivedAt: s.arrived_at,
      departedAt: s.departed_at,
      etaAt: etas[s.seq] ?? null,
    }));

  if (trip.status === 'planned' || !progress) return { ...base, stops: viewerStops({}), progress: null };

  if (trip.status === 'finished') {
    return {
      ...base,
      stops: viewerStops({}),
      progress: {
        lat: null,
        lng: null,
        speedKmh: null,
        heading: null,
        lastFixAt: progress.last_fix_at,
        distanceDoneM: progress.distance_done_m,
        currentStopSeq: null,
        nextStopSeq: null,
        offRoute: false,
        etaNextAt: null,
        etaFinalAt: null,
      },
    };
  }

  const state = toProgressState(progress);
  const nowIso = progress.last_fix_at ?? trip.started_at ?? new Date().toISOString();
  const etas = ctx ? computeStopEtas(ctx, stops.map(toStopState), state, nowIso) : {};
  return {
    ...base,
    stops: viewerStops(etas),
    progress: {
      lat: state.lat,
      lng: state.lng,
      speedKmh: state.speedKmh,
      heading: state.heading,
      lastFixAt: state.lastFixAt,
      distanceDoneM: state.distanceDoneM,
      currentStopSeq: state.currentStopSeq,
      nextStopSeq: state.nextStopSeq,
      offRoute: state.offRoute,
      etaNextAt: state.etaNextAt,
      etaFinalAt: state.etaFinalAt,
    },
  };
}
