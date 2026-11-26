import { describe, expect, it } from 'vitest';
import { simplifyLine } from './geo-simplify';
import type { LngLat } from './types';

/** ~1 m theo vĩ độ */
const M = 1 / 111_195;

describe('simplifyLine', () => {
  it('đường thẳng thu về 2 điểm đầu cuối', () => {
    const line: LngLat[] = Array.from({ length: 101 }, (_, i) => [106 + i * 0.001, 10]);
    expect(simplifyLine(line, 15)).toEqual([line[0], line[100]]);
  });

  it('góc vuông giữ lại điểm góc', () => {
    const a: LngLat[] = Array.from({ length: 50 }, (_, i) => [106 + i * 0.0005, 10]);
    const corner: LngLat = [106 + 50 * 0.0005, 10];
    const b: LngLat[] = Array.from({ length: 50 }, (_, i) => [corner[0], 10 + (i + 1) * 0.0005]);
    const line = [...a, corner, ...b];
    expect(simplifyLine(line, 15)).toEqual([line[0], corner, line[line.length - 1]]);
  });

  it('nhiễu nhỏ hơn ngưỡng bị loại', () => {
    const line: LngLat[] = Array.from({ length: 21 }, (_, i) => [106 + i * 0.001, 10 + (i % 2 ? 5 : -5) * M]);
    const out = simplifyLine(line, 15);
    expect(out).toEqual([line[0], line[20]]);
  });

  it('lệch lớn hơn ngưỡng được giữ', () => {
    const line: LngLat[] = [
      [106, 10],
      [106.001, 10 + 40 * M],
      [106.002, 10],
    ];
    expect(simplifyLine(line, 15)).toEqual(line);
  });

  it('luôn giữ các chỉ số trong keepIdx (theo thứ tự, không trùng)', () => {
    const line: LngLat[] = Array.from({ length: 101 }, (_, i) => [106 + i * 0.001, 10]);
    const out = simplifyLine(line, 15, [30, 70, 30, 0, 100, -1, 500]);
    expect(out).toEqual([line[0], line[30], line[70], line[100]]);
  });

  it('đầu vào ngắn trả về bản sao', () => {
    expect(simplifyLine([], 15)).toEqual([]);
    const one: LngLat[] = [[106, 10]];
    expect(simplifyLine(one, 15)).toEqual(one);
    const two: LngLat[] = [
      [106, 10],
      [106, 10],
    ];
    expect(simplifyLine(two, 15)).toEqual(two);
  });

  it('tuyến tổng hợp 30k điểm: < 3000 điểm ở 15 m, < 200 ms', () => {
    let seed = 42;
    const rand = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed / 2_147_483_648;
    };
    const line: LngLat[] = [];
    let lng = 106;
    let lat = 10;
    let bearing = 0;
    for (let i = 0; i < 30_000; i++) {
      // Đường cong thoai thoải, bước ~10 m, nhiễu GPS ~1 m
      bearing += (rand() - 0.5) * 0.02 + (i % 3000 === 0 ? Math.PI / 3 : 0);
      lng += Math.cos(bearing) * 10 * M / Math.cos(lat * (Math.PI / 180));
      lat += Math.sin(bearing) * 10 * M;
      line.push([lng + (rand() - 0.5) * 2 * M, lat + (rand() - 0.5) * 2 * M]);
    }
    const keep = [0, 7_500, 15_000, 22_500, 29_999];
    const t0 = performance.now();
    const out = simplifyLine(line, 15, keep);
    const ms = performance.now() - t0;
    expect(out.length).toBeLessThan(3000);
    expect(out.length).toBeGreaterThan(5);
    expect(ms).toBeLessThan(200);
    for (const k of keep) expect(out).toContain(line[k]);
  });
});
