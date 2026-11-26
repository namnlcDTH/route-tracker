import { describe, expect, it } from 'vitest';
import { haversineM, nearestSegment, projectOnSegment } from './geo';

describe('haversineM', () => {
  it('1 độ kinh ở xích đạo ≈ 111 195 m', () => {
    expect(haversineM({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(111195, -1);
  });
  it('cùng điểm = 0', () => {
    expect(haversineM({ lat: 10, lng: 106 }, { lat: 10, lng: 106 })).toBe(0);
  });
});

describe('projectOnSegment', () => {
  it('điểm lệch 0.001° phía trên giữa đoạn', () => {
    const r = projectOnSegment({ lat: 0.001, lng: 0.5 }, [0, 0], [1, 0]);
    expect(r.t).toBeCloseTo(0.5, 6);
    expect(r.distanceM).toBeCloseTo(111.2, 0);
  });
  it('điểm nằm trước đầu đoạn bị kẹp t = 0', () => {
    const r = projectOnSegment({ lat: 0, lng: -0.1 }, [0, 0], [1, 0]);
    expect(r.t).toBe(0);
    expect(r.distanceM).toBeCloseTo(11119.5, -1);
  });
});

describe('nearestSegment', () => {
  const line: [number, number][] = [[0, 0], [1, 0], [2, 0]];
  it('tìm đúng đoạn gần nhất', () => {
    const r = nearestSegment({ lat: 0, lng: 1.5 }, line, 0, 10);
    expect(r.segIndex).toBe(1);
    expect(r.t).toBeCloseTo(0.5, 6);
  });
  it('chỉ tìm trong cửa sổ cho phép', () => {
    const r = nearestSegment({ lat: 0, lng: 1.5 }, line, 0, 0);
    expect(r.segIndex).toBe(0);
    expect(r.t).toBe(1);
  });
  it('kẹp cửa sổ ra ngoài biên', () => {
    const r = nearestSegment({ lat: 0, lng: 0.2 }, line, -20, 5000);
    expect(r.segIndex).toBe(0);
  });
});

describe('edge cases', () => {
  it('nearestSegment ném lỗi khi geometry < 2 điểm', () => {
    const p = { lat: 0, lng: 0 };
    expect(() => nearestSegment(p, [], 0, 0)).toThrow('ít nhất 2 điểm');
    expect(() => nearestSegment(p, [[0, 0]], 0, 0)).toThrow('ít nhất 2 điểm');
  });
  it('projectOnSegment với đoạn độ dài 0', () => {
    const r = projectOnSegment({ lat: 10.001, lng: 106 }, [106, 10], [106, 10]);
    expect(r.t).toBe(0);
    expect(r.distanceM).toBeCloseTo(111.2, 0);
  });
  it('projectOnSegment co giãn theo cos(lat) ở vĩ độ khác 0', () => {
    const r = projectOnSegment({ lat: 16, lng: 106.001 }, [106, 15.99], [106, 16.01]);
    expect(r.t).toBeCloseTo(0.5, 6);
    expect(r.distanceM).toBeCloseTo(106.9, 0);
  });
  it('projectOnSegment quá cuối đoạn kẹp t = 1', () => {
    const r = projectOnSegment({ lat: 0, lng: 1.2 }, [0, 0], [1, 0]);
    expect(r.t).toBe(1);
    expect(r.distanceM).toBeCloseTo(22239, -1);
  });
});
