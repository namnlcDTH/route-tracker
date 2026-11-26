import { describe, expect, it } from 'vitest';
import { createSpeedEstimator, median } from './speed-source';

describe('median', () => {
  it('lẻ lấy giữa, chẵn lấy trung bình', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 3])).toBe(2);
    expect(median([5])).toBe(5);
  });
});

describe('createSpeedEstimator', () => {
  it('dùng speedMps và làm mượt bằng trung vị 3 giá trị', () => {
    const e = createSpeedEstimator();
    expect(e.push({ lat: 10, lng: 106, tMs: 0, speedMps: 10 })).toBeCloseTo(36);
    expect(e.push({ lat: 10, lng: 106, tMs: 1000, speedMps: 30 })).toBeCloseTo(72); // (36+108)/2
    expect(e.push({ lat: 10, lng: 106, tMs: 2000, speedMps: 20 })).toBeCloseTo(72);
    expect(e.push({ lat: 10, lng: 106, tMs: 3000, speedMps: 0 })).toBeCloseTo(72); // [108,72,0] → 72
  });

  it('speedMps null → tính từ fix trước (1–30 s)', () => {
    const e = createSpeedEstimator();
    e.push({ lat: 10, lng: 106, tMs: 0, speedMps: null });
    // 0,001° kinh độ ở vĩ độ 10 ≈ 109,5 m trong 5 s ≈ 78,8 km/h
    const v = e.push({ lat: 10, lng: 106.001, tMs: 5000, speedMps: null });
    expect(v).toBeGreaterThan(78);
    expect(v).toBeLessThan(80);
  });

  it('không tính được quá 3 s → null và xoá lịch sử', () => {
    const e = createSpeedEstimator();
    e.push({ lat: 10, lng: 106, tMs: 0, speedMps: 20 });
    expect(e.push({ lat: 10, lng: 106, tMs: 60_000, speedMps: null })).toBeNull(); // dt > 30 s
    expect(e.push({ lat: 10, lng: 106, tMs: 61_000, speedMps: 10 })).toBeCloseTo(36); // cửa sổ đã xoá
  });

  it('fix null-speed cách nhau 0,9 s vẫn tính được tốc độ so với fix cũ hơn', () => {
    const e = createSpeedEstimator();
    e.push({ lat: 10, lng: 106, tMs: 0, speedMps: null });
    expect(e.push({ lat: 10, lng: 106.0002, tMs: 900, speedMps: null })).toBeNull(); // dt 0,9 s, chưa có giá trị
    const v = e.push({ lat: 10, lng: 106.0004, tMs: 1800, speedMps: null }); // so với fix t=0 (dt 1,8 s)
    expect(v).not.toBeNull();
    expect(v as number).toBeGreaterThan(86);
    expect(v as number).toBeLessThan(89);
  });

  it('fix không tính được trong 3 s kể từ giá trị hợp lệ → giữ trung vị cũ', () => {
    const e = createSpeedEstimator();
    e.push({ lat: 10, lng: 106, tMs: 0, speedMps: 20 });
    expect(e.push({ lat: 10, lng: 106.001, tMs: 500, speedMps: null })).toBeCloseTo(72); // dt < 1 s
    expect(e.push({ lat: 10, lng: 106.001, tMs: 3000, speedMps: Number.NaN })).toBeCloseTo(72); // đúng 3 s
    expect(e.push({ lat: 10, lng: 106.001, tMs: 3100, speedMps: Number.NaN })).toBeNull(); // > 3 s
    expect(e.push({ lat: 10, lng: 106.001, tMs: 3200, speedMps: 10 })).toBeCloseTo(36);
  });

  it('fix có thời gian không sau fix trước không làm prev lùi', () => {
    const e = createSpeedEstimator();
    e.push({ lat: 10, lng: 106, tMs: 5000, speedMps: null });
    e.push({ lat: 10, lng: 106.5, tMs: 4000, speedMps: null }); // cũ hơn: bỏ qua
    const v = e.push({ lat: 10, lng: 106.001, tMs: 10_000, speedMps: null }); // so với t=5000
    expect(v as number).toBeGreaterThan(78);
    expect(v as number).toBeLessThan(80);
  });

  it('bỏ speedMps âm hoặc không hữu hạn', () => {
    const e = createSpeedEstimator();
    expect(e.push({ lat: 10, lng: 106, tMs: 0, speedMps: -1 })).toBeNull();
    expect(e.push({ lat: 10, lng: 106, tMs: 0, speedMps: Number.NaN })).toBeNull();
  });
});
