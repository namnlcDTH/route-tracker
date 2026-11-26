import { describe, expect, it } from 'vitest';
import { processBatch } from './process-batch';
import { makeRouteContext } from './route-context';
import { at, makeLineRoute, makeStops, pt, SEG } from './test-helpers';
import { initialProgress, type ProgressState, type StopState } from './types';

const ctx = makeRouteContext(makeLineRoute());
type Prev = { state: ProgressState; stops: StopState[] };
const run = (points: ReturnType<typeof pt>[], prev: Prev = { state: initialProgress(), stops: makeStops() }) =>
  processBatch(ctx, prev.stops, prev.state, points);
const secAfter = (iso: string | null, base: string) => (Date.parse(iso!) - Date.parse(base)) / 1000;

describe('processBatch – chiếu lên tuyến', () => {
  it('tính quãng đã đi từ điểm chiếu', () => {
    const r = run([pt(106.025, 60)]);
    expect(r.state.distanceDoneM).toBeCloseTo(2.5 * SEG, -1);
    expect(r.accepted).toHaveLength(1);
    expect(r.state.lastFixAt).toBe(at(60));
  });

  it('không lùi khi điểm sau nằm phía sau', () => {
    const r = run([pt(106.03, 60), pt(106.01, 120)]);
    expect(r.state.distanceDoneM).toBeCloseTo(3 * SEG, -1);
  });

  it('sắp xếp theo recordedAt trước khi xử lý', () => {
    const r = run([pt(106.03, 120), pt(106.01, 60)]);
    expect(r.state.distanceDoneM).toBeCloseTo(3 * SEG, -1);
    expect(r.accepted.map((a) => a.recordedAt)).toEqual([at(60), at(120)]);
  });
});

describe('processBatch – lọc', () => {
  it('bỏ điểm có accuracy > 100 m', () => {
    const r = run([pt(106.02, 60, { accuracyM: 150 })]);
    expect(r.accepted).toHaveLength(0);
    expect(r.state.distanceDoneM).toBe(0);
  });

  it('bỏ điểm cũ hơn hoặc bằng lastFixAt', () => {
    const first = run([pt(106.02, 60)]);
    const r = run([pt(106.03, 30), pt(106.03, 60)], first);
    expect(r.accepted).toHaveLength(0);
  });
});

describe('processBatch – tốc độ', () => {
  it('dùng coords.speed nếu có', () => {
    const r = run([pt(106.0, 10, { speedMps: 10 })]);
    expect(r.state.speedKmh).toBeCloseTo(36, 6);
  });

  it('tính từ quãng đường/thời gian khi thiếu speed', () => {
    const r = run([pt(106.0, 10, { speedMps: null }), pt(106.01, 70, { speedMps: null })]);
    expect(r.accepted[0].speedKmh).toBeNull();
    expect(r.state.speedKmh).toBeCloseTo((SEG / 60) * 3.6, 0);
  });
});

describe('processBatch – lệch tuyến', () => {
  it('cần ≥ 3 điểm liên tiếp > 300 m, quay về < 150 m thì hết', () => {
    const off = (lng: number, sec: number) => pt(lng, sec, { lat: 10.005 });
    const b1 = run([off(106.02, 60), off(106.021, 65)]);
    expect(b1.state.offRoute).toBe(false);
    expect(b1.state.offRouteStreak).toBe(2);

    const b2 = run([off(106.022, 70)], b1);
    expect(b2.state.offRoute).toBe(true);

    const b3 = run([pt(106.023, 80)], b2);
    expect(b3.state.offRoute).toBe(false);
    expect(b3.state.offRouteStreak).toBe(0);
  });
});

describe('processBatch – điểm dừng', () => {
  it('rời điểm xuất phát khi cách > 400 m', () => {
    const r = run([pt(106.005, 30)]);
    expect(r.stops[0].departedAt).toBe(at(30));
    expect(r.state.currentStopSeq).toBeNull();
    expect(r.state.nextStopSeq).toBe(1);
    expect(r.changedStopSeqs).toEqual([0]);
  });

  it('đến điểm 1 trong 300 m, rời khi > 400 m', () => {
    const b1 = run([pt(106.02, 100), pt(106.049, 200)]);
    expect(b1.stops[1].arrivedAt).toBe(at(200));
    expect(b1.state.currentStopSeq).toBe(1);
    expect(b1.state.nextStopSeq).toBe(2);
    expect(b1.changedStopSeqs).toEqual([0, 1]);

    const b2 = run([pt(106.06, 900)], b1);
    expect(b2.stops[1].departedAt).toBe(at(900));
    expect(b2.state.currentStopSeq).toBeNull();
    expect(b2.state.nextStopSeq).toBe(2);
  });

  it('bỏ qua điểm 1 nếu đã vượt quá nó > 1000 m trên tuyến mà không ghé', () => {
    const r = run([pt(106.02, 100), pt(106.07, 400)]);
    expect(r.stops[1].arrivedAt).toBeNull();
    expect(r.state.nextStopSeq).toBe(2);
  });

  it('đến điểm cuối: next = null, ETA đích = giờ đến', () => {
    const r = run([pt(106.02, 100), pt(106.05, 200), pt(106.06, 1200), pt(106.099, 1500)]);
    expect(r.stops[2].arrivedAt).toBe(at(1500));
    expect(r.state.currentStopSeq).toBe(2);
    expect(r.state.nextStopSeq).toBeNull();
    expect(r.state.etaNextAt).toBeNull();
    expect(r.state.etaFinalAt).toBe(at(1500));
  });
});

describe('processBatch – ETA', () => {
  it('đang chạy: ETA điểm kế và đích (có dwell 15 phút của điểm 1)', () => {
    const r = run([pt(106.02, 100)]);
    expect(secAfter(r.state.etaNextAt, at(100))).toBeCloseTo((3 * SEG) / 20, 0);
    expect(secAfter(r.state.etaFinalAt, at(100))).toBeCloseTo((8 * SEG) / 20 + 900, 0);
  });

  it('đang nghỉ ở điểm 1 được 5 phút: cộng 10 phút còn lại', () => {
    const b1 = run([pt(106.02, 100), pt(106.049, 200)]);
    const b2 = run([pt(106.05, 500)], b1);
    expect(b2.state.currentStopSeq).toBe(1);
    expect(secAfter(b2.state.etaFinalAt, at(500))).toBeCloseTo((5 * SEG) / 20 + 600, 0);
    expect(b2.state.etaNextAt).toBe(b2.state.etaFinalAt);
  });

  it('không thay đổi input', () => {
    const stops = makeStops();
    const state = initialProgress();
    processBatch(ctx, stops, state, [pt(106.02, 100)]);
    expect(stops[0].departedAt).toBeNull();
    expect(state.distanceDoneM).toBe(0);
  });
});
