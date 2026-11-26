import { describe, expect, it } from 'vitest';
import type { RoadClass, RouteResult } from '@/lib/routing/types';
import { buildSpeedZones, compactSpeedRoute, segmentLimit, toSpeedRoute, zoneAt } from './zones';

function route(maxspeed: (number | null)[], cls?: (RoadClass | null)[]): RouteResult {
  const n = maxspeed.length;
  return {
    geometry: Array.from({ length: n + 1 }, (_, i) => [106 + i * 0.01, 10] as [number, number]),
    segDistanceM: new Array(n).fill(1000),
    segDurationS: new Array(n).fill(50),
    segMaxspeedKmh: maxspeed,
    legEndIndex: [n],
    totalDistanceM: n * 1000,
    totalDurationS: n * 50,
    ...(cls ? { segRoadClass: cls } : {}),
  };
}

describe('segmentLimit', () => {
  it('ưu tiên maxspeed thật', () => {
    expect(segmentLimit(route([60], ['motorway']), 0)).toEqual({ kmh: 60, estimated: false });
  });
  it('thiếu maxspeed → mặc định theo loại đường', () => {
    const r = route([null, null, null, null, null], ['motorway', 'trunk', 'primary', 'secondary', 'other']);
    expect([0, 1, 2, 3, 4].map((i) => segmentLimit(r, i))).toEqual([
      { kmh: 90, estimated: true },
      { kmh: 80, estimated: true },
      { kmh: 80, estimated: true },
      null,
      null,
    ]);
  });
  it('chuyến cũ không có segRoadClass → null', () => {
    expect(segmentLimit(route([null]), 0)).toBeNull();
  });
});

describe('buildSpeedZones', () => {
  it('gộp đoạn liền nhau cùng giới hạn, tách khi khác estimated hoặc có khoảng trống', () => {
    const r = route([50, 50, null, null, 80, null, 90], [null, null, 'trunk', 'trunk', null, 'other', null]);
    expect(buildSpeedZones(r)).toEqual([
      { fromSeg: 0, toSeg: 1, kmh: 50, estimated: false },
      { fromSeg: 2, toSeg: 3, kmh: 80, estimated: true },
      { fromSeg: 4, toSeg: 4, kmh: 80, estimated: false },
      { fromSeg: 6, toSeg: 6, kmh: 90, estimated: false },
    ]);
  });
});

describe('zoneAt', () => {
  const zones = buildSpeedZones(route([50, 50, null, 90], [null, null, 'other', null]));
  it('tìm vùng chứa đoạn', () => {
    expect(zoneAt(zones, 0)).toEqual({ kmh: 50, estimated: false });
    expect(zoneAt(zones, 1)).toEqual({ kmh: 50, estimated: false });
    expect(zoneAt(zones, 3)).toEqual({ kmh: 90, estimated: false });
  });
  it('đoạn nằm ngoài mọi vùng → null', () => {
    expect(zoneAt(zones, 2)).toBeNull();
    expect(zoneAt(zones, 99)).toBeNull();
    expect(zoneAt([], 0)).toBeNull();
  });
});

describe('toSpeedRoute', () => {
  it('giữ geometry và kèm zones', () => {
    const r = route([50]);
    expect(toSpeedRoute(r)).toEqual({ geometry: r.geometry, zones: [{ fromSeg: 0, toSeg: 0, kmh: 50, estimated: false }] });
  });
});

describe('compactSpeedRoute', () => {
  it('làm tròn toạ độ geometry 5 chữ số thập phân, giữ zones', () => {
    const r = {
      geometry: [
        [106.123456789, 10.987654321],
        [106.1, 10.2],
      ] as [number, number][],
      zones: [{ fromSeg: 0, toSeg: 0, kmh: 50, estimated: false }],
    };
    expect(compactSpeedRoute(r)).toEqual({
      geometry: [
        [106.12346, 10.98765],
        [106.1, 10.2],
      ],
      zones: r.zones,
    });
  });
});
