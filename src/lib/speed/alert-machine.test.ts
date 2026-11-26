import { describe, expect, it } from 'vitest';
import { initialAlertState, stepAlert, type AlertAction, type AlertInput } from './alert-machine';
import type { SpeedLimit } from './zones';

const L50: SpeedLimit = { kmh: 50, estimated: false };
const L80: SpeedLimit = { kmh: 80, estimated: false };
const E80: SpeedLimit = { kmh: 80, estimated: true };

/** Chạy chuỗi input, trả về các action kèm thời điểm và trạng thái cuối. */
function run(inputs: AlertInput[]) {
  let s = initialAlertState();
  const out: (AlertAction & { t: number })[] = [];
  for (const i of inputs) {
    const r = stepAlert(s, i);
    s = r.state;
    out.push(...r.actions.map((a) => ({ ...a, t: i.tMs })));
  }
  return { state: s, actions: out };
}
const over = (r: ReturnType<typeof run>) => r.actions.filter((a) => a.type === 'overspeed');
const limits = (r: ReturnType<typeof run>) => r.actions.filter((a) => a.type === 'limit');
const seq = (pairs: [number, number | null][], limit: SpeedLimit | null = L50): AlertInput[] =>
  pairs.map(([tMs, speedKmh]) => ({ tMs, speedKmh, limit }));

describe('vượt tốc độ', () => {
  it('chưa cảnh báo khi vượt < 5 s, cảnh báo đúng lúc 5 s', () => {
    const r1 = run(seq([[0, 60], [1000, 60], [4999, 60]]));
    expect(over(r1)).toEqual([]);
    expect(r1.state.over).toBe(false);
    const r2 = run(seq([[0, 60], [5000, 60]]));
    expect(over(r2)).toEqual([{ type: 'overspeed', kmh: 50, t: 5000 }]);
    expect(r2.state.over).toBe(true);
  });

  it('chỉ tính là vượt khi > giới hạn + 5', () => {
    expect(over(run(seq([[0, 55], [6000, 55]])))).toEqual([]);
  });

  it('nhắc lại sau mỗi 30 s', () => {
    const r = run(seq([[0, 60], [5000, 60], [34_999, 60], [35_000, 60], [65_000, 60]]));
    expect(over(r).map((a) => a.t)).toEqual([5000, 35_000, 65_000]);
  });

  it('đang vượt, giảm vào khoảng (+2, +5] → vẫn giữ trạng thái vượt, không phát thêm', () => {
    const r = run(seq([[0, 60], [5000, 60], [6000, 54], [7000, 60]]));
    expect(r.state.over).toBe(true);
    expect(over(r).map((a) => a.t)).toEqual([5000]);
  });

  it('≤ giới hạn + 2 → hết vượt, lần sau phải đủ 5 s mới cảnh báo', () => {
    const r = run(seq([[0, 60], [5000, 60], [6000, 52], [7000, 60], [11_999, 60], [12_000, 60]]));
    expect(over(r).map((a) => a.t)).toEqual([5000, 12_000]);
  });

  it('chưa vượt mà rơi vào khoảng (+2, +5] → đếm lại từ đầu', () => {
    const r = run(seq([[0, 60], [3000, 54], [4000, 60], [8999, 60], [9000, 60]]));
    expect(over(r).map((a) => a.t)).toEqual([9000]);
  });

  it('mất giới hạn hoặc mất tốc độ → hết vượt', () => {
    const r1 = run([...seq([[0, 60], [5000, 60]]), { tMs: 6000, speedKmh: 60, limit: null }]);
    expect(r1.state.over).toBe(false);
    const r2 = run(seq([[0, 60], [5000, 60], [6000, null]]));
    expect(r2.state.over).toBe(false);
  });

  it('biển ước lượng vẫn cảnh báo vượt tốc độ', () => {
    const r = run(seq([[0, 90], [5000, 90]], E80));
    expect(over(r)).toEqual([{ type: 'overspeed', kmh: 80, t: 5000 }]);
  });
});

describe('đổi biển', () => {
  it('đọc giới hạn mới khi ổn định ≥ 3 s', () => {
    const r = run(seq([[0, 40], [1000, 40], [2999, 40], [3000, 40], [10_000, 40]], L80));
    expect(limits(r)).toEqual([{ type: 'limit', kmh: 80, t: 3000 }]);
    expect(r.state.settledLimit).toBe(80);
  });

  it('dao động giữa hai giới hạn → đếm lại', () => {
    const r = run([
      { tMs: 0, speedKmh: 40, limit: L80 },
      { tMs: 1000, speedKmh: 40, limit: L50 },
      { tMs: 2000, speedKmh: 40, limit: L80 },
      { tMs: 4999, speedKmh: 40, limit: L80 },
      { tMs: 5000, speedKmh: 40, limit: L80 },
    ]);
    expect(limits(r)).toEqual([{ type: 'limit', kmh: 80, t: 5000 }]);
  });

  it('biển ước lượng: chốt nhưng không đọc', () => {
    const r = run(seq([[0, 40], [3000, 40]], E80));
    expect(limits(r)).toEqual([]);
    expect(r.state.settledLimit).toBe(80);
  });

  it('limit null giữ giới hạn đã chốt, quay lại cùng giới hạn thì không đọc lại', () => {
    const r = run([
      ...seq([[0, 40], [3000, 40]], L80),
      { tMs: 4000, speedKmh: 40, limit: null },
      ...seq([[5000, 40], [9000, 40]], L80),
    ]);
    expect(limits(r).map((a) => a.t)).toEqual([3000]);
  });
});
