import type { SpeedLimit } from './zones';

export const ALERT = {
  overMarginKmh: 5,
  clearMarginKmh: 2,
  overHoldMs: 5_000,
  repeatMs: 30_000,
  limitStableMs: 3_000,
} as const;

export interface AlertState {
  over: boolean;
  overSince: number | null;
  lastOverAnnounceAt: number | null;
  /** giới hạn đã chốt (đã ổn định ≥ limitStableMs) */
  settledLimit: number | null;
  candidate: number | null;
  candidateSince: number | null;
}

export type AlertAction = { type: 'overspeed'; kmh: number } | { type: 'limit'; kmh: number };

export interface AlertInput {
  tMs: number;
  speedKmh: number | null;
  limit: SpeedLimit | null;
}

export function initialAlertState(): AlertState {
  return {
    over: false,
    overSince: null,
    lastOverAnnounceAt: null,
    settledLimit: null,
    candidate: null,
    candidateSince: null,
  };
}

export function stepAlert(prev: AlertState, input: AlertInput): { state: AlertState; actions: AlertAction[] } {
  const s: AlertState = { ...prev };
  const actions: AlertAction[] = [];
  const { tMs, speedKmh, limit } = input;

  // Đổi biển
  if (!limit || limit.kmh === s.settledLimit) {
    s.candidate = null;
    s.candidateSince = null;
  } else {
    if (s.candidate !== limit.kmh || s.candidateSince === null) {
      s.candidate = limit.kmh;
      s.candidateSince = tMs;
    }
    if (tMs - s.candidateSince >= ALERT.limitStableMs) {
      s.settledLimit = limit.kmh;
      s.candidate = null;
      s.candidateSince = null;
      if (!limit.estimated) actions.push({ type: 'limit', kmh: limit.kmh });
    }
  }

  // Vượt tốc độ
  const exceeding = limit !== null && speedKmh !== null && speedKmh > limit.kmh + ALERT.overMarginKmh;
  const clear = limit === null || speedKmh === null || speedKmh <= limit.kmh + ALERT.clearMarginKmh;
  if (exceeding) {
    if (s.overSince === null) s.overSince = tMs;
    if (!s.over) {
      if (tMs - s.overSince >= ALERT.overHoldMs) {
        s.over = true;
        s.lastOverAnnounceAt = tMs;
        actions.push({ type: 'overspeed', kmh: limit.kmh });
      }
    } else if (s.lastOverAnnounceAt === null || tMs - s.lastOverAnnounceAt >= ALERT.repeatMs) {
      s.lastOverAnnounceAt = tMs;
      actions.push({ type: 'overspeed', kmh: limit.kmh });
    }
  } else if (clear || !s.over) {
    s.over = false;
    s.overSince = null;
  }

  return { state: s, actions };
}
