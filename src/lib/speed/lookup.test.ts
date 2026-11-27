import { describe, expect, it } from 'vitest';
import type { LngLat } from '@/lib/types';
import { createLimitTracker } from './lookup';
import type { SpeedRoute } from './zones';

// 1000 đoạn dọc vĩ tuyến 10°, mỗi đoạn 0,001° (~110 m)
const geometry: LngLat[] = Array.from({ length: 1001 }, (_, i) => [106 + i * 0.001, 10]);
const sr: SpeedRoute = {
  geometry,
  zones: [
    { fromSeg: 0, toSeg: 99, kmh: 50, estimated: false },
    { fromSeg: 500, toSeg: 999, kmh: 80, estimated: true },
  ],
};
const at = (seg: number, dLat = 0) => ({ lat: 10 + dLat, lng: 106 + (seg + 0.5) * 0.001 });

describe('createLimitTracker', () => {
  it('trả giới hạn của vùng chứa đoạn gần nhất', () => {
    const t = createLimitTracker(sr);
    expect(t.update(at(10))).toEqual({ offRoute: false, limit: { kmh: 50, estimated: false }, segIndex: 10, t: expect.any(Number) });
  });

  it('đoạn không thuộc vùng nào → limit null nhưng vẫn trên tuyến', () => {
    const t = createLimitTracker(sr);
    expect(t.update(at(200))).toEqual({ offRoute: false, limit: null, segIndex: 200, t: expect.any(Number) });
  });

  it('cách tuyến > 60 m → ngoài tuyến', () => {
    const t = createLimitTracker(sr);
    expect(t.update(at(10, 0.001))).toEqual({ offRoute: true, limit: null, segIndex: null, t: null }); // ~111 m
  });

  it('nhảy xa ngoài cửa sổ → quét lại toàn tuyến', () => {
    const t = createLimitTracker(sr);
    t.update(at(10));
    expect(t.update(at(900)).segIndex).toBe(900);
  });

  it('tuyến < 2 điểm → luôn ngoài tuyến', () => {
    const t = createLimitTracker({ geometry: [[106, 10]], zones: [] });
    expect(t.update(at(0))).toEqual({ offRoute: true, limit: null, segIndex: null, t: null });
  });
});
