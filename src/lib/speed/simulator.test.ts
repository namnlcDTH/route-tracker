import { describe, expect, it } from 'vitest';
import type { LngLat } from '@/lib/types';
import { cumulativeDistances, pointAtDistance } from './simulator';

const g: LngLat[] = [
  [106, 10],
  [106.01, 10],
  [106.02, 10],
];
const cum = cumulativeDistances(g);

describe('cumulativeDistances', () => {
  it('bắt đầu 0, tăng dần, ~1095 m mỗi đoạn', () => {
    expect(cum).toHaveLength(3);
    expect(cum[0]).toBe(0);
    expect(cum[1]).toBeCloseTo(1095, -1);
    expect(cum[2]).toBeCloseTo(2 * cum[1], 6);
  });
});

describe('pointAtDistance', () => {
  it('nội suy tuyến tính trong đoạn', () => {
    const p = pointAtDistance(g, cum, cum[1] * 1.5);
    expect(p.lat).toBeCloseTo(10, 9);
    expect(p.lng).toBeCloseTo(106.015, 9);
  });
  it('kẹp vào hai đầu tuyến', () => {
    expect(pointAtDistance(g, cum, -5)).toEqual({ lat: 10, lng: 106 });
    expect(pointAtDistance(g, cum, 1e9)).toEqual({ lat: 10, lng: 106.02 });
  });
});
