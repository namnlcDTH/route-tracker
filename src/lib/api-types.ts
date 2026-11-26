import type { ProgressState } from '@/lib/progress/types';

export interface PositionsResponse {
  accepted: number;
  /** true khi lô cũ hơn tiến độ đã lưu nên không được ghi (accepted = 0) */
  stale?: boolean;
  progress: ProgressState;
  nextStop: { seq: number; name: string; remainingM: number } | null;
  atFinalStop: boolean;
}
