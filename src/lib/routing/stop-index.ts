import type { RouteResult } from './types';

/** Chỉ số toạ độ trên tuyến của từng điểm dừng (waypoint đã được Mapbox bắt vào đường). */
export function stopRouteIndices(route: RouteResult): number[] {
  return [0, ...route.legEndIndex];
}
