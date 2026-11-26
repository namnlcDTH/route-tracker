import { describe, expect, it } from 'vitest';
import type { Maneuver } from '@/lib/routing/types';
import type { LngLat } from '@/lib/types';
import { createGuide, routeBearing } from './guidance';

// 10 đoạn đi về phía đông, mỗi đoạn ~100 m (ở vĩ độ 0, 1e-3° kinh ≈ 111 m → dùng tỉ lệ tương đối).
const geometry: LngLat[] = Array.from({ length: 11 }, (_, i) => [106 + i * 0.0009, 0]);
const segM = 0.0009 * 111_319.49;
const maneuvers: Maneuver[] = [
  { at: 0, type: 'depart', name: 'A' },
  { at: 4, type: 'turn', modifier: 'right', name: 'B' },
  { at: 10, type: 'arrive_final', name: 'B', stopSeq: 1 },
];

describe('createGuide', () => {
  const guide = createGuide(geometry, maneuvers);

  it('bước kế tiếp, khoảng cách tới đó, bước sau nữa khi gần (< 1 km)', () => {
    const g = guide.at(1, 0.5)!;
    expect(g.next.at).toBe(4);
    expect(g.distanceM).toBeCloseTo(2.5 * segM, -1);
    expect(g.after?.at).toBe(10);
    expect(g.currentName).toBe('A');
  });

  it('qua chỗ rẽ thì chuyển sang bước sau và đổi tên đường hiện tại', () => {
    const g = guide.at(5, 0)!;
    expect(g.next.at).toBe(10);
    expect(g.distanceM).toBeCloseTo(5 * segM, -1);
    expect(g.after).toBeNull();
    expect(g.currentName).toBe('B');
  });

  it('sát điểm rẽ vẫn còn là bước kế tiếp, đi qua thì chuyển', () => {
    expect(guide.at(3, 0.99)!.next.at).toBe(4);
    expect(guide.at(4, 0.01)!.next.at).toBe(10);
  });

  it('bước sau nữa xa hơn 1 km thì không hiện', () => {
    const far: LngLat[] = Array.from({ length: 31 }, (_, i) => [106 + i * 0.0009, 0]);
    const g = createGuide(far, [
      { at: 0, type: 'depart', name: '' },
      { at: 2, type: 'turn', modifier: 'left', name: 'X' },
      { at: 30, type: 'arrive_final', name: '' },
    ]).at(0, 0)!;
    expect(g.after).toBeNull();
  });

  it('qua bước cuối hoặc không có bước → null', () => {
    expect(guide.at(9, 1)).toBeNull();
    expect(createGuide(geometry, []).at(1, 0)).toBeNull();
  });
});

describe('routeBearing', () => {
  it('hướng của đoạn (độ, 0 = bắc, theo chiều kim đồng hồ)', () => {
    expect(routeBearing(geometry, 0)).toBeCloseTo(90, 0);
    expect(routeBearing([[106, 10], [106, 10.01]], 0)).toBeCloseTo(0, 0);
    expect(routeBearing([[106, 10], [105.99, 10]], 0)).toBeCloseTo(270, 0);
  });
  it('chỉ số ngoài phạm vi → null', () => {
    expect(routeBearing(geometry, 10)).toBeNull();
  });
});
