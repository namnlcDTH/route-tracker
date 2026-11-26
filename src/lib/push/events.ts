import type { ProgressState, StopState } from '@/lib/progress/types';

export const NEAR_FINAL_MIN = 30;
/** Không báo near_final khi chuyến mới chạy chưa đủ số phút này (tránh báo ngay sau khi khởi hành ở chuyến ngắn). */
export const NEAR_FINAL_MIN_RUN_MIN = 10;

export type TripEvent =
  | { type: 'start'; key: 'start'; at: string; etaFinalAt: string | null }
  | { type: 'arrive'; key: string; seq: number; at: string }
  | { type: 'depart'; key: string; seq: number; at: string; nextSeq: number | null }
  | { type: 'near_final'; key: 'near_final'; minutes: number }
  | { type: 'arrive_final'; key: 'arrive_final'; at: string }
  | { type: 'finish'; key: 'finish'; at: string };

/** Sự kiện sinh ra bởi một lô vị trí đã áp dụng (so điểm dừng trước/sau và tiến độ mới). */
export function detectBatchEvents(
  prevStops: StopState[],
  nextStops: StopState[],
  next: ProgressState,
  opts: { startedAt?: string | null } = {},
): TripEvent[] {
  const n = nextStops.length;
  const prevBySeq = new Map(prevStops.map((s) => [s.seq, s]));
  const out: TripEvent[] = [];
  let finalArrived = false;

  for (const s of [...nextStops].sort((a, b) => a.seq - b.seq)) {
    const p = prevBySeq.get(s.seq);
    if (!p) continue;
    if (!p.arrivedAt && s.arrivedAt) {
      if (s.seq === n - 1) {
        out.push({ type: 'arrive_final', key: 'arrive_final', at: s.arrivedAt });
        finalArrived = true;
      } else if (s.seq > 0) {
        out.push({ type: 'arrive', key: `arrive:${s.seq}`, seq: s.seq, at: s.arrivedAt });
      }
    }
    if (!p.departedAt && s.departedAt && s.seq > 0 && s.seq < n - 1) {
      out.push({ type: 'depart', key: `depart:${s.seq}`, seq: s.seq, at: s.departedAt, nextSeq: s.seq + 1 < n ? s.seq + 1 : null });
    }
  }

  const final = nextStops.find((s) => s.seq === n - 1);
  if (!finalArrived && final && !final.arrivedAt && next.etaFinalAt && next.lastFixAt) {
    const minutes = (Date.parse(next.etaFinalAt) - Date.parse(next.lastFixAt)) / 60_000;
    const runMin = opts.startedAt ? (Date.parse(next.lastFixAt) - Date.parse(opts.startedAt)) / 60_000 : Infinity;
    if (minutes <= NEAR_FINAL_MIN && !(runMin < NEAR_FINAL_MIN_RUN_MIN)) {
      out.push({ type: 'near_final', key: 'near_final', minutes: Math.max(1, Math.round(minutes)) });
    }
  }
  return out;
}

/** ETA đến điểm cuối theo kế hoạch: bắt đầu + thời gian chạy + nghỉ dự kiến ở các điểm giữa. */
export function plannedFinalEta(startIso: string, totalDurationS: number, stops: StopState[]): string {
  const n = stops.length;
  const dwellMin = stops.filter((s) => s.seq > 0 && s.seq < n - 1).reduce((sum, s) => sum + s.plannedDwellMin, 0);
  return new Date(Date.parse(startIso) + totalDurationS * 1000 + dwellMin * 60_000).toISOString();
}
