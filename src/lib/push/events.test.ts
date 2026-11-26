import { describe, expect, it } from 'vitest';
import { initialProgress, type ProgressState, type StopState } from '@/lib/progress/types';
import { detectBatchEvents, NEAR_FINAL_MIN, plannedFinalEta } from './events';

const T0 = '2026-12-01T01:00:00.000Z';
const at = (min: number) => new Date(Date.parse(T0) + min * 60_000).toISOString();

function stops(): StopState[] {
  return [0, 1, 2, 3].map((seq) => ({
    seq,
    lat: 10,
    lng: 106 + seq * 0.01,
    plannedDwellMin: seq === 1 || seq === 2 ? 15 : 0,
    routeIndex: seq * 10,
    arrivedAt: seq === 0 ? T0 : null,
    departedAt: null,
  }));
}
const progress = (p: Partial<ProgressState> = {}): ProgressState => ({ ...initialProgress(), ...p });

describe('detectBatchEvents', () => {
  it('không có thay đổi → rỗng', () => {
    expect(detectBatchEvents(stops(), stops(), progress())).toEqual([]);
  });

  it('đến và rời điểm giữa; không báo rời điểm xuất phát', () => {
    const prev = stops();
    const next = stops();
    next[0].departedAt = at(1);
    next[1].arrivedAt = at(10);
    next[1].departedAt = at(20);
    expect(detectBatchEvents(prev, next, progress({ nextStopSeq: 2 }))).toEqual([
      { type: 'arrive', key: 'arrive:1', seq: 1, at: at(10) },
      { type: 'depart', key: 'depart:1', seq: 1, at: at(20), nextSeq: 2 },
    ]);
  });

  it('đến điểm cuối → arrive_final, không kèm near_final', () => {
    const next = stops();
    next[3].arrivedAt = at(90);
    const ev = detectBatchEvents(stops(), next, progress({ lastFixAt: at(90), etaFinalAt: at(90) }));
    expect(ev).toEqual([{ type: 'arrive_final', key: 'arrive_final', at: at(90) }]);
  });

  it('còn ≤ 30 phút tới đích → near_final (làm tròn phút, tối thiểu 1)', () => {
    expect(detectBatchEvents(stops(), stops(), progress({ lastFixAt: at(0), etaFinalAt: at(NEAR_FINAL_MIN) }))).toEqual([
      { type: 'near_final', key: 'near_final', minutes: 30 },
    ]);
    expect(
      detectBatchEvents(stops(), stops(), progress({ lastFixAt: at(0), etaFinalAt: new Date(Date.parse(T0) + 10_000).toISOString() })),
    ).toEqual([{ type: 'near_final', key: 'near_final', minutes: 1 }]);
  });

  it('còn > 30 phút hoặc thiếu ETA → không near_final', () => {
    expect(detectBatchEvents(stops(), stops(), progress({ lastFixAt: at(0), etaFinalAt: at(31) }))).toEqual([]);
    expect(detectBatchEvents(stops(), stops(), progress({ lastFixAt: at(0), etaFinalAt: null }))).toEqual([]);
  });

  it('sắp xếp theo seq, near_final cuối cùng', () => {
    const next = stops();
    next[2].arrivedAt = at(50);
    next[1].departedAt = at(40);
    const ev = detectBatchEvents(stops(), next, progress({ nextStopSeq: 3, lastFixAt: at(50), etaFinalAt: at(60) }));
    expect(ev.map((e) => e.key)).toEqual(['depart:1', 'arrive:2', 'near_final']);
  });
});

describe('plannedFinalEta', () => {
  it('giờ bắt đầu + thời gian chạy + nghỉ ở các điểm giữa', () => {
    // 3600 s chạy + 15 + 15 phút nghỉ
    expect(plannedFinalEta(T0, 3600, stops())).toBe(at(90));
  });
});
