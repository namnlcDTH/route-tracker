import { describe, expect, it, vi } from 'vitest';
import fixture from './__fixtures__/mapbox-3stops.json';
import { buildRouteResult, MapboxRoutingProvider, toKmh, type MapboxDirectionsResponse } from './mapbox';
import { RoutingError } from './types';
import { stopRouteIndices } from './stop-index';

const res = fixture as unknown as MapboxDirectionsResponse;

describe('toKmh', () => {
  it('quy đổi các dạng maxspeed', () => {
    expect(toKmh({ speed: 50, unit: 'km/h' })).toBe(50);
    expect(toKmh({ speed: 30, unit: 'mph' })).toBe(48);
    expect(toKmh({ unknown: true })).toBeNull();
    expect(toKmh({ none: true })).toBeNull();
    expect(toKmh(undefined)).toBeNull();
  });
});

describe('buildRouteResult', () => {
  it('ghép annotation các leg thành mảng toàn tuyến', () => {
    const r = buildRouteResult(res);
    expect(r.geometry).toHaveLength(4);
    expect(r.segDistanceM).toEqual([1095.1, 1095.1, 1095.1]);
    expect(r.segDurationS).toEqual([60, 60, 55]);
    expect(r.segMaxspeedKmh).toEqual([50, null, 48]);
    expect(r.legEndIndex).toEqual([2, 3]);
    expect(r.totalDistanceM).toBe(3285.3);
    expect(r.totalDurationS).toBe(175);
  });

  it('code khác Ok → RoutingError', () => {
    expect(() => buildRouteResult({ code: 'NoRoute', message: 'No route found' })).toThrow(RoutingError);
  });

  it('số annotation không khớp geometry → RoutingError', () => {
    const bad = structuredClone(res);
    bad.routes![0].geometry.coordinates.push([106.04, 10]);
    expect(() => buildRouteResult(bad)).toThrow(RoutingError);
  });
});

describe('stopRouteIndices', () => {
  it('điểm đầu = 0, các điểm sau = legEndIndex', () => {
    expect(stopRouteIndices(buildRouteResult(res))).toEqual([0, 2, 3]);
  });
});

describe('MapboxRoutingProvider', () => {
  it('gọi đúng URL và trả RouteResult', async () => {
    const fetchImpl = vi.fn(async () => Response.json(fixture));
    const p = new MapboxRoutingProvider('tok', fetchImpl as unknown as typeof fetch);
    const r = await p.route([
      { lat: 10, lng: 106 },
      { lat: 10, lng: 106.02 },
      { lat: 10, lng: 106.03 },
    ]);
    expect(r.legEndIndex).toEqual([2, 3]);
    const url = new URL((fetchImpl.mock.calls[0] as unknown as [string])[0]);
    expect(url.pathname).toBe(
      '/directions/v5/mapbox/driving/106.000000,10.000000;106.020000,10.000000;106.030000,10.000000',
    );
    expect(url.searchParams.get('geometries')).toBe('geojson');
    expect(url.searchParams.get('overview')).toBe('full');
    expect(url.searchParams.get('annotations')).toBe('maxspeed,duration,distance');
    expect(url.searchParams.get('access_token')).toBe('tok');
  });

  it('HTTP lỗi → RoutingError', async () => {
    const fetchImpl = vi.fn(async () => Response.json({ message: 'Not Authorized' }, { status: 401 }));
    const p = new MapboxRoutingProvider('bad', fetchImpl as unknown as typeof fetch);
    await expect(p.route([{ lat: 10, lng: 106 }, { lat: 10, lng: 107 }])).rejects.toThrow('Not Authorized');
  });
});
