import { describe, expect, it } from 'vitest';
import { durationAt, makeRouteContext, positionAlong } from './route-context';
import { makeLineRoute, SEG } from './test-helpers';

const ctx = makeRouteContext(makeLineRoute());

describe('makeRouteContext', () => {
  it('cộng dồn quãng đường và thời gian theo chỉ số toạ độ', () => {
    expect(ctx.cumDist).toHaveLength(11);
    expect(ctx.cumDist[0]).toBe(0);
    expect(ctx.cumDist[5]).toBeCloseTo(5 * SEG, 6);
    expect(ctx.cumDur[10]).toBeCloseTo((10 * SEG) / 20, 6);
  });
});

describe('positionAlong', () => {
  it('giữa đoạn 2', () => {
    const r = positionAlong(ctx, 2.5 * SEG);
    expect(r.seg).toBe(2);
    expect(r.frac).toBeCloseTo(0.5, 6);
  });
  it('đầu tuyến', () => {
    expect(positionAlong(ctx, 0)).toEqual({ seg: 0, frac: 0 });
  });
  it('vượt cuối tuyến thì kẹp ở đoạn cuối, frac = 1', () => {
    expect(positionAlong(ctx, 99 * SEG)).toEqual({ seg: 9, frac: 1 });
  });
});

describe('durationAt', () => {
  it('thời gian chạy tới một vị trí trên tuyến', () => {
    expect(durationAt(ctx, 2.5 * SEG)).toBeCloseTo((2.5 * SEG) / 20, 6);
    expect(durationAt(ctx, ctx.cumDist[10])).toBeCloseTo(ctx.cumDur[10], 6);
  });
});
