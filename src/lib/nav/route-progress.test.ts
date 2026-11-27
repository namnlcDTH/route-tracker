import { describe, expect, it } from 'vitest';
import { createLimitTracker } from '@/lib/speed/lookup';
import { cumulativeDistances } from '@/lib/speed/simulator';
import type { SpeedRoute } from '@/lib/speed/zones';
import type { LngLat } from '@/lib/types';
import {
  distanceAt,
  limitSigns,
  locateAtDistance,
  pointOnRoute,
  remainingLine,
  upcomingLimit,
} from './route-progress';

// Đường thẳng đông–tây ở vĩ độ 10, mỗi đoạn ~109 m (0.001° kinh độ).
const G: LngLat[] = Array.from({ length: 11 }, (_, i) => [106 + i * 0.001, 10]);
const cum = cumulativeDistances(G);

describe('pointOnRoute / remainingLine', () => {
  it('nội suy trong đoạn', () => {
    const p = pointOnRoute(G, { seg: 2, t: 0.5 });
    expect(p.lng).toBeCloseTo(106.0025, 6);
    expect(p.lat).toBe(10);
  });

  it('phần còn lại bắt đầu tại vị trí xe, bỏ các điểm đã qua', () => {
    const r = remainingLine(G, { seg: 2, t: 0.5 });
    expect(r[0][0]).toBeCloseTo(106.0025, 6);
    expect(r.slice(1)).toEqual(G.slice(3));
  });

  it('chưa có vị trí → giữ nguyên tuyến', () => {
    expect(remainingLine(G, null)).toBe(G);
  });
});

describe('distanceAt / locateAtDistance', () => {
  it('đi và về khớp nhau', () => {
    const pos = locateAtDistance(cum, 350);
    expect(pos.seg).toBe(3);
    expect(distanceAt(cum, pos)).toBeCloseTo(350, 6);
  });

  it('kẹp hai đầu', () => {
    expect(locateAtDistance(cum, -5)).toEqual({ seg: 0, t: 0 });
    expect(locateAtDistance(cum, 1e9)).toEqual({ seg: 9, t: 1 });
  });
});

describe('bám tuyến khi GPS lệch', () => {
  it('điểm lệch 25 m về phía bắc được chiếu đúng lên đường', () => {
    const route: SpeedRoute = { geometry: G, zones: [] };
    const tracker = createLimitTracker(route);
    // 25 m về phía bắc của điểm giữa đoạn 4
    const r = tracker.update({ lat: 10 + 25 / 111_320, lng: 106.0045 });
    expect(r.offRoute).toBe(false);
    const p = pointOnRoute(G, { seg: r.segIndex!, t: r.t! });
    expect(p.lat).toBeCloseTo(10, 6);
    expect(p.lng).toBeCloseTo(106.0045, 5);
  });
});

const R: SpeedRoute = {
  geometry: G,
  zones: [
    { fromSeg: 0, toSeg: 2, kmh: 60, estimated: false },
    { fromSeg: 3, toSeg: 4, kmh: 60, estimated: true },
    { fromSeg: 5, toSeg: 6, kmh: 40, estimated: false },
    { fromSeg: 8, toSeg: 9, kmh: 40, estimated: false },
  ],
};

describe('limitSigns', () => {
  it('chỉ đặt biển khi giới hạn đổi hoặc sau quãng không có dữ liệu', () => {
    expect(limitSigns(R).map((s) => [s.seg, s.kmh])).toEqual([
      [0, 60],
      [5, 40],
      [8, 40],
    ]);
    expect(limitSigns(R)[1]).toMatchObject({ lng: G[5][0], lat: 10 });
  });
});

describe('upcomingLimit', () => {
  const signs = limitSigns(R);
  const current = { kmh: 60, estimated: true };

  it('báo biển 40 phía trước khi vào tầm nhìn', () => {
    const u = upcomingLimit(signs, cum, { seg: 3, t: 0 }, current, 400);
    expect(u?.kmh).toBe(40);
    expect(u!.distanceM).toBeCloseTo(cum[5] - cum[3], 3);
  });

  it('ngoài tầm nhìn thì chưa báo', () => {
    expect(upcomingLimit(signs, cum, { seg: 0, t: 0 }, current, 400)).toBeNull();
  });

  it('biển giống giới hạn đang chạy thì bỏ qua', () => {
    expect(upcomingLimit(signs, cum, { seg: 6, t: 0 }, { kmh: 40, estimated: false }, 400)).toBeNull();
  });
});
