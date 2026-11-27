/**
 * Tạo tuyến demo tĩnh (src/lib/demo/route.json) cho trang /demo.
 * Chạy lại khi muốn đổi tuyến: npm run demo:route
 * Dùng Mapbox nếu có MAPBOX_ACCESS_TOKEN trong .env.local, không thì dùng máy chủ OSRM công khai
 * (cùng định dạng phản hồi, nhưng không có giới hạn tốc độ → gán 50 km/h tham khảo cho cả tuyến).
 */
import { writeFileSync } from 'node:fs';
import { loadEnvConfig } from '@next/env';
import { buildRouteResult, MapboxRoutingProvider, type MapboxDirectionsResponse } from '../src/lib/routing/mapbox';
import type { RouteResult } from '../src/lib/routing/types';
import { compactSpeedRoute, toSpeedRoute } from '../src/lib/speed/zones';
import { DEMO_STOPS } from '../src/lib/demo/stops';

async function main() {
  loadEnvConfig(process.cwd());
  const token = process.env.MAPBOX_ACCESS_TOKEN;
  const r = token ? await new MapboxRoutingProvider(token).route(DEMO_STOPS) : await osrm();
  const route = compactSpeedRoute(toSpeedRoute(r, DEMO_STOPS.map((s) => s.name)));
  if (route.zones.length === 0) {
    route.zones = [{ fromSeg: 0, toSeg: r.segDistanceM.length - 1, kmh: 50, estimated: true }];
  }
  writeFileSync('src/lib/demo/route.json', JSON.stringify(route) + '\n');
  console.log({
    km: (r.totalDistanceM / 1000).toFixed(2),
    coords: r.geometry.length,
    maneuvers: r.maneuvers?.length ?? 0,
    zones: route.zones.length,
  });
}

async function osrm(): Promise<RouteResult> {
  const coords = DEMO_STOPS.map((s) => `${s.lng},${s.lat}`).join(';');
  const qs = 'geometries=geojson&overview=full&steps=true&annotations=distance,duration';
  const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?${qs}`);
  return buildRouteResult((await res.json()) as MapboxDirectionsResponse);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
