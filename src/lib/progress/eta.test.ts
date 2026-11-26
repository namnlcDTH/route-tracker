import { describe, expect, it } from 'vitest';
import { computeStopEtas } from './eta';
import { makeRouteContext } from './route-context';
import { at, makeLineRoute, makeStops, SEG } from './test-helpers';
import { initialProgress } from './types';

const ctx = makeRouteContext(makeLineRoute());
const secAfter = (iso: string, base: string) => (Date.parse(iso) - Date.parse(base)) / 1000;

describe('computeStopEtas', () => {
  it('đang chạy giữa điểm 0 và 1: cộng dwell của điểm 1 vào ETA điểm 2', () => {
    const state = { ...initialProgress(), currentStopSeq: null, nextStopSeq: 1, distanceDoneM: 2 * SEG };
    const etas = computeStopEtas(ctx, makeStops(), state, at(100));
    expect(secAfter(etas[1], at(100))).toBeCloseTo((3 * SEG) / 20, 0);
    expect(secAfter(etas[2], at(100))).toBeCloseTo((8 * SEG) / 20 + 15 * 60, 0);
    expect(etas[0]).toBeUndefined();
  });

  it('đang nghỉ ở điểm 1 được 5 phút: cộng 10 phút dwell còn lại', () => {
    const stops = makeStops();
    stops[1].arrivedAt = at(200);
    const state = { ...initialProgress(), currentStopSeq: 1, nextStopSeq: 2, distanceDoneM: 5 * SEG };
    const etas = computeStopEtas(ctx, stops, state, at(500));
    expect(secAfter(etas[2], at(500))).toBeCloseTo((5 * SEG) / 20 + 600, 0);
  });

  it('nghỉ quá giờ thì phần dwell còn lại là 0', () => {
    const stops = makeStops();
    stops[1].arrivedAt = at(0);
    const state = { ...initialProgress(), currentStopSeq: 1, nextStopSeq: 2, distanceDoneM: 5 * SEG };
    const etas = computeStopEtas(ctx, stops, state, at(3600));
    expect(secAfter(etas[2], at(3600))).toBeCloseTo((5 * SEG) / 20, 0);
  });

  it('nowIso không hợp lệ → rỗng, không throw', () => {
    const state = { ...initialProgress(), currentStopSeq: null, nextStopSeq: 1, distanceDoneM: 2 * SEG };
    expect(computeStopEtas(ctx, makeStops(), state, 'not-a-date')).toEqual({});
  });

  it('nextStopSeq âm → rỗng', () => {
    const state = { ...initialProgress(), currentStopSeq: null, nextStopSeq: -1, distanceDoneM: 0 };
    expect(computeStopEtas(ctx, makeStops(), state, at(0))).toEqual({});
  });

  it('arrivedAt không parse được → coi như vừa tới, đủ 15 phút dwell', () => {
    const stops = makeStops();
    stops[1].arrivedAt = 'garbage';
    const state = { ...initialProgress(), currentStopSeq: 1, nextStopSeq: 2, distanceDoneM: 5 * SEG };
    const etas = computeStopEtas(ctx, stops, state, at(500));
    expect(secAfter(etas[2], at(500))).toBeCloseTo((5 * SEG) / 20 + 15 * 60, 0);
  });

  it('currentStopSeq trỏ tới điểm không tồn tại → không throw, bỏ qua dwell còn lại', () => {
    const state = { ...initialProgress(), currentStopSeq: 99, nextStopSeq: 2, distanceDoneM: 5 * SEG };
    const etas = computeStopEtas(ctx, makeStops(), state, at(500));
    expect(secAfter(etas[2], at(500))).toBeCloseTo((5 * SEG) / 20, 0);
  });

  it('không còn điểm kế tiếp → rỗng', () => {
    const state = { ...initialProgress(), currentStopSeq: 2, nextStopSeq: null, distanceDoneM: 10 * SEG };
    expect(computeStopEtas(ctx, makeStops(), state, at(9999))).toEqual({});
  });
});
