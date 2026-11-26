import { describe, expect, it } from 'vitest';
import { haversineM } from '@/lib/geo';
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

// ---- Các tình huống thực tế (review) ----
const M_PER_DEG_LAT = 111195;
const mPerDegLng = SEG / 0.01;

function routeFrom(geometry: [number, number][]) {
  const segDistanceM = geometry
    .slice(1)
    .map((c, i) => haversineM({ lat: geometry[i][1], lng: geometry[i][0] }, { lat: c[1], lng: c[0] }));
  const segDurationS = segDistanceM.map((d) => d / 20);
  const totalDistanceM = segDistanceM.reduce((a, b) => a + b, 0);
  return makeRouteContext({
    geometry,
    segDistanceM,
    segDurationS,
    segMaxspeedKmh: segDistanceM.map(() => null),
    legEndIndex: [],
    totalDistanceM,
    totalDurationS: totalDistanceM / 20,
  });
}
const mkStop = (seq: number, lat: number, lng: number, routeIndex: number, dwell = 0): StopState => ({
  seq,
  lat,
  lng,
  plannedDwellMin: dwell,
  routeIndex,
  arrivedAt: seq === 0 ? at(0) : null,
  departedAt: null,
});

describe('processBatch – cửa sổ chiếu bị giới hạn theo tốc độ', () => {
  it('không nhảy sang chiều về của nhánh cụt 3 km (đường đi/về cách 15 m)', () => {
    const dLat = 15 / M_PER_DEG_LAT;
    const step = 0.0009; // ≈ 100 m
    const geometry: [number, number][] = [];
    for (let i = 0; i <= 30; i++) geometry.push([106 + i * step, 10]);
    for (let i = 30; i >= 0; i--) geometry.push([106 + i * step, 10 + dLat]);
    geometry.push([106 + 20 * step, 10 + dLat]);
    const spurCtx = routeFrom(geometry);
    const stops = [
      mkStop(0, 10, 106, 0),
      mkStop(1, 10, 106 + 30 * step, 30, 5),
      mkStop(2, 10 + dLat, 106 + 20 * step, geometry.length - 1),
    ];
    const fixes = [];
    for (let k = 0; k <= 15; k++) {
      const lng = 106 + (200 * k) / mPerDegLng;
      // chiều đi: lệch 8 m về phía làn ngược lại (trừ điểm đầu)
      fixes.push(pt(lng, k * 10, { lat: k === 0 ? 10 : 10 + 8 / M_PER_DEG_LAT }));
    }
    const r = processBatch(spurCtx, stops, initialProgress(), fixes);
    expect(r.stops[1].arrivedAt).not.toBeNull();
  });
});

describe('processBatch – tuyến dài, điểm đầu tiên ở xa', () => {
  it('điểm đầu (bắt đầu muộn) chiếu đúng ở đoạn 3500/5000, rồi bám theo', () => {
    const geometry: [number, number][] = Array.from({ length: 5001 }, (_, i) => [106 + i * 0.0002, 10]);
    const longCtx = routeFrom(geometry);
    const segLen = longCtx.route.segDistanceM[0];
    const stops = [mkStop(0, 10, 106, 0), mkStop(1, 10, 106 + 2500 * 0.0002, 2500), mkStop(2, 10, 106 + 5000 * 0.0002, 5000)];
    const b1 = processBatch(longCtx, stops, initialProgress(), [pt(106 + 3500 * 0.0002, 10)]);
    expect(b1.state.distanceDoneM).toBeCloseTo(3500 * segLen, -2);
    expect(b1.state.offRoute).toBe(false);

    const more = [1, 2, 3].map((k) => pt(106 + 3500 * 0.0002 + (100 * k) / mPerDegLng, 10 + 5 * k));
    const b2 = processBatch(longCtx, b1.stops, b1.state, more);
    expect(b2.state.distanceDoneM).toBeCloseTo(3500 * segLen + 300, -2);
    expect(b2.state.offRoute).toBe(false);
  });
});

describe('processBatch – chặn ghé ngang (drive-by)', () => {
  const dLat = 30 / M_PER_DEG_LAT;
  const geometry: [number, number][] = [
    [106.0, 10],
    [106.005, 10],
    [106.018, 10],
    [106.018, 10 + dLat],
    [106.005, 10 + dLat],
    [106.0, 10 + dLat],
  ];
  const c = routeFrom(geometry);
  const stops = [mkStop(0, 10, 106.0, 0), mkStop(1, 10 + dLat, 106.005, 4), mkStop(2, 10 + dLat, 106.0, 5)];

  it('đi ngang cách 30 m ở chiều đi không tính là đến; chiều về thì có', () => {
    const b1 = processBatch(c, stops, initialProgress(), [pt(106.0, 0), pt(106.0045, 30), pt(106.005, 40)]);
    expect(b1.stops[1].arrivedAt).toBeNull();

    const back: ReturnType<typeof pt>[] = [];
    let sec = 50;
    for (let lng = 106.0072; lng <= 106.018; lng += 0.0018) back.push(pt(lng, (sec += 10)));
    for (let lng = 106.0162; lng >= 106.0045; lng -= 0.0018) back.push(pt(lng, (sec += 10), { lat: 10 + dLat }));
    const b2 = processBatch(c, b1.stops, b1.state, back);
    expect(b2.stops[1].arrivedAt).not.toBeNull();
  });
});

describe('processBatch – rời điểm dừng có tính sai số GPS', () => {
  it('accuracy lớn không đủ để kết luận đã rời; chắc chắn thì rời', () => {
    const b1 = run([pt(106.02, 100), pt(106.049, 200)]);
    const parked = run([pt(106.05 - 280 / mPerDegLng, 300)], b1);
    expect(parked.state.currentStopSeq).toBe(1);

    const unsure = run([pt(106.05 - 450 / mPerDegLng, 400, { accuracyM: 90 })], parked);
    expect(unsure.stops[1].departedAt).toBeNull();
    expect(unsure.state.currentStopSeq).toBe(1);

    const sure = run([pt(106.05 - 600 / mPerDegLng, 500, { accuracyM: 10 })], unsure);
    expect(sure.stops[1].departedAt).toBe(at(500));
    expect(sure.state.currentStopSeq).toBeNull();
  });
});

describe('processBatch – điểm có giờ ở tương lai', () => {
  it('bỏ điểm sau maxRecordedAt và không đẩy lastFixAt', () => {
    const r = processBatch(ctx, makeStops(), initialProgress(), [pt(106.02, 50), pt(106.03, 99999)], {
      maxRecordedAt: at(100),
    });
    expect(r.accepted).toHaveLength(1);
    expect(r.state.lastFixAt).toBe(at(50));
  });
});

describe('processBatch – điểm trước khi chuyến bắt đầu', () => {
  it('bỏ điểm trước minRecordedAt', () => {
    const r = processBatch(ctx, makeStops(), initialProgress(), [pt(106.01, 10), pt(106.02, 50)], {
      minRecordedAt: at(30),
    });
    expect(r.accepted).toHaveLength(1);
    expect(r.state.lastFixAt).toBe(at(50));
  });
});
