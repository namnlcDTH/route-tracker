import { describe, expect, it } from 'vitest';
import { FakeRoutingProvider } from './fake';

describe('FakeRoutingProvider', () => {
  it('tạo tuyến thẳng 10 đoạn mỗi chặng, đúng bất biến của RouteResult', async () => {
    const r = await new FakeRoutingProvider().route([
      { lat: 10, lng: 106 },
      { lat: 10, lng: 106.1 },
      { lat: 10.1, lng: 106.1 },
    ]);
    expect(r.geometry).toHaveLength(21);
    expect(r.segDistanceM).toHaveLength(20);
    expect(r.segDurationS).toHaveLength(20);
    // Chặng 1: biển 50 thật; các chặng sau: không biển, đường trunk (→ 80 ước lượng ở GĐ2)
    expect(r.segMaxspeedKmh.slice(0, 10).every((v) => v === 50)).toBe(true);
    expect(r.segMaxspeedKmh.slice(10).every((v) => v === null)).toBe(true);
    expect(r.segRoadClass).toHaveLength(20);
    expect(r.segRoadClass!.slice(0, 10).every((v) => v === 'primary')).toBe(true);
    expect(r.segRoadClass!.slice(10).every((v) => v === 'trunk')).toBe(true);
    expect(r.legEndIndex).toEqual([10, 20]);
    expect(r.geometry[10]).toEqual([106.1, 10]);
    expect(r.totalDistanceM).toBeCloseTo(r.segDistanceM.reduce((a, b) => a + b, 0), 6);
  });
});
