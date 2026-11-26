import { haversineM } from '@/lib/geo';
import type { LatLng, LngLat } from '@/lib/types';
import type { RouteResult, RoutingProvider } from './types';

const STEPS_PER_LEG = 10;
const SPEED_MPS = 60 / 3.6;

/** Tuyến thẳng giữa các điểm, 60 km/h. Chỉ dùng cho E2E và dev không có Mapbox. */
export class FakeRoutingProvider implements RoutingProvider {
  async route(stops: LatLng[]): Promise<RouteResult> {
    const geometry: LngLat[] = [[stops[0].lng, stops[0].lat]];
    const legEndIndex: number[] = [];
    for (let s = 1; s < stops.length; s++) {
      const a = stops[s - 1];
      const b = stops[s];
      for (let k = 1; k <= STEPS_PER_LEG; k++) {
        const f = k / STEPS_PER_LEG;
        geometry.push([a.lng + (b.lng - a.lng) * f, a.lat + (b.lat - a.lat) * f]);
      }
      legEndIndex.push(geometry.length - 1);
    }
    const segDistanceM = geometry
      .slice(1)
      .map((c, i) => haversineM({ lat: geometry[i][1], lng: geometry[i][0] }, { lat: c[1], lng: c[0] }));
    const segDurationS = segDistanceM.map((d) => d / SPEED_MPS);
    return {
      geometry,
      segDistanceM,
      segDurationS,
      segMaxspeedKmh: segDistanceM.map(() => null),
      legEndIndex,
      totalDistanceM: segDistanceM.reduce((x, y) => x + y, 0),
      totalDurationS: segDurationS.reduce((x, y) => x + y, 0),
    };
  }
}
