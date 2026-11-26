import { haversineM } from '@/lib/geo';
import type { LatLng, LngLat } from '@/lib/types';
import type { Maneuver, RoadClass, RouteResult, RoutingProvider } from './types';

const STEPS_PER_LEG = 10;
const SPEED_MPS = 60 / 3.6;

/** Dữ liệu tốc độ giả cho E2E GĐ2: chặng 1 có biển 50, các chặng sau là trunk không biển. */
const FIRST_LEG_MAXSPEED = 50;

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
    // Chỉ dẫn giả để E2E và chế độ mô phỏng có thẻ rẽ: một chỗ rẽ phải ở giữa mỗi chặng.
    const maneuvers: Maneuver[] = [{ at: 0, type: 'depart', name: 'Đường giả 1' }];
    legEndIndex.forEach((end, i) => {
      const name = `Đường giả ${i + 1}`;
      maneuvers.push({ at: end - STEPS_PER_LEG / 2, type: 'turn', modifier: 'right', name });
      const final = i === legEndIndex.length - 1;
      maneuvers.push({ at: end, type: final ? 'arrive_final' : 'arrive_stop', name, stopSeq: i + 1 });
    });
    return {
      geometry,
      segDistanceM,
      segDurationS,
      segMaxspeedKmh: segDistanceM.map((_, i) => (i < STEPS_PER_LEG ? FIRST_LEG_MAXSPEED : null)),
      segRoadClass: segDistanceM.map((_, i): RoadClass => (i < STEPS_PER_LEG ? 'primary' : 'trunk')),
      legEndIndex,
      totalDistanceM: segDistanceM.reduce((x, y) => x + y, 0),
      totalDurationS: segDurationS.reduce((x, y) => x + y, 0),
      maneuvers,
    };
  }
}
