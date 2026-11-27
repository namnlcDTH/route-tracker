import { describe, expect, it, vi } from 'vitest';
import plain from './__fixtures__/mapbox-3stops.json';
import withSteps from './__fixtures__/mapbox-3stops-steps.json';
import { buildRouteResult, MapboxRoutingProvider, type MapboxDirectionsResponse } from './mapbox';

describe('buildRouteResult + steps', () => {
  it('có steps → segRoadClass theo từng đoạn', () => {
    const r = buildRouteResult(withSteps as unknown as MapboxDirectionsResponse);
    expect(r.segRoadClass).toEqual(['trunk', 'motorway', 'other']);
    expect(r.segMaxspeedKmh).toEqual([50, null, 48]);
  });

  it('có steps → maneuvers theo chỉ số toạ độ', () => {
    const r = buildRouteResult(withSteps as unknown as MapboxDirectionsResponse);
    expect(r.maneuvers?.map((m) => [m.at, m.type, m.stopSeq])).toEqual([
      [0, 'depart', undefined],
      [1, 'turn', undefined],
      [2, 'arrive_stop', 1],
      [3, 'arrive_final', 2],
    ]);
  });

  it('không có steps → không có segRoadClass', () => {
    const r = buildRouteResult(plain as unknown as MapboxDirectionsResponse);
    expect(r.segRoadClass).toBeUndefined();
    expect(r.maneuvers).toBeUndefined();
  });

  it('provider gửi steps=true', async () => {
    const fetchImpl = vi.fn(async () => Response.json(withSteps));
    const p = new MapboxRoutingProvider('tok', fetchImpl as unknown as typeof fetch);
    await p.route([
      { lat: 10, lng: 106 },
      { lat: 10, lng: 106.02 },
      { lat: 10, lng: 106.03 },
    ]);
    const url = new URL((fetchImpl.mock.calls[0] as unknown as [string])[0]);
    expect(url.searchParams.get('steps')).toBe('true');
  });
});
