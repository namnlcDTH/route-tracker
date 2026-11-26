import type { ProgressState } from '@/lib/progress/types';

export interface PositionsResponse {
  accepted: number;
  progress: ProgressState;
  nextStop: { seq: number; name: string; remainingM: number } | null;
  atFinalStop: boolean;
}
