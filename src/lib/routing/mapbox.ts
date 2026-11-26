import type { LatLng, LngLat } from '@/lib/types';
import { buildManeuvers, type ManeuverLeg } from './maneuvers';
import { legRoadClasses, type MapboxStep } from './road-class';
import { RoutingError, type RoadClass, type RouteResult, type RoutingProvider } from './types';

interface MapboxMaxspeed {
  speed?: number;
  unit?: 'km/h' | 'mph';
  unknown?: boolean;
  none?: boolean;
}

interface MapboxLeg {
  annotation?: { distance: number[]; duration: number[]; maxspeed?: MapboxMaxspeed[] };
  steps?: MapboxStep[];
}

export interface MapboxDirectionsResponse {
  code: string;
  message?: string;
  routes?: {
    distance: number;
    duration: number;
    geometry: { coordinates: LngLat[] };
    legs: MapboxLeg[];
  }[];
}

export const ROUTE_TIMEOUT_MS = 10_000;

function safeMessage(m: unknown): string | undefined {
  return typeof m === 'string' && m ? m.slice(0, 200) : undefined;
}

export function toKmh(m: MapboxMaxspeed | undefined): number | null {
  if (!m || m.unknown || m.none || typeof m.speed !== 'number') return null;
  return m.unit === 'mph' ? Math.round(m.speed * 1.609344) : m.speed;
}

export function buildRouteResult(res: MapboxDirectionsResponse): RouteResult {
  if (res.code !== 'Ok' || !res.routes?.length) {
    throw new RoutingError(safeMessage(res.message) ?? `Mapbox trả về ${String(res.code)}`);
  }
  const route = res.routes[0];
  const segDistanceM: number[] = [];
  const segDurationS: number[] = [];
  const segMaxspeedKmh: (number | null)[] = [];
  const legEndIndex: number[] = [];
  const segRoadClass: (RoadClass | null)[] = [];
  const hasSteps = (route.legs ?? []).some((l) => Array.isArray(l.steps));

  for (const leg of route.legs ?? []) {
    const a = leg.annotation;
    if (!a || a.distance.length !== a.duration.length) throw new RoutingError('Mapbox thiếu annotation');
    segDistanceM.push(...a.distance);
    segDurationS.push(...a.duration);
    for (let i = 0; i < a.distance.length; i++) segMaxspeedKmh.push(toKmh(a.maxspeed?.[i]));
    segRoadClass.push(...legRoadClasses(leg.steps, a.distance.length));
    legEndIndex.push(segDistanceM.length);
  }

  const geometry = route.geometry.coordinates;
  if (geometry.length !== segDistanceM.length + 1) {
    throw new RoutingError(
      `Số toạ độ (${geometry.length}) không khớp số đoạn annotation (${segDistanceM.length})`,
    );
  }
  const maneuvers = hasSteps ? buildManeuvers(route.legs as unknown as ManeuverLeg[], segDistanceM.length) : undefined;
  return {
    geometry,
    segDistanceM,
    segDurationS,
    segMaxspeedKmh,
    legEndIndex,
    totalDistanceM: route.distance,
    totalDurationS: route.duration,
    ...(hasSteps ? { segRoadClass } : {}),
    ...(maneuvers ? { maneuvers } : {}),
  };
}

export class MapboxRoutingProvider implements RoutingProvider {
  constructor(
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async route(stops: LatLng[]): Promise<RouteResult> {
    const coords = stops.map((s) => `${s.lng.toFixed(6)},${s.lat.toFixed(6)}`).join(';');
    const qs = new URLSearchParams({
      geometries: 'geojson',
      overview: 'full',
      annotations: 'maxspeed,duration,distance',
      steps: 'true',
      access_token: this.token,
    });
    let res: Response;
    try {
      res = await this.fetchImpl(`https://api.mapbox.com/directions/v5/mapbox/driving/${coords}?${qs}`, {
        signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS),
      });
    } catch {
      throw new RoutingError('Không kết nối được Mapbox');
    }
    const parsed: unknown = await res.json().catch(() => ({ code: 'InvalidResponse' }));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new RoutingError('Mapbox trả về dữ liệu không hợp lệ');
    }
    const json = parsed as MapboxDirectionsResponse;
    if (!res.ok) throw new RoutingError(safeMessage(json.message) ?? `Mapbox HTTP ${res.status}`);
    return buildRouteResult(json);
  }
}
