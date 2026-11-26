export interface StopState {
  seq: number;
  lat: number;
  lng: number;
  plannedDwellMin: number;
  routeIndex: number;
  arrivedAt: string | null;
  departedAt: string | null;
}

export interface ProgressState {
  lat: number | null;
  lng: number | null;
  speedKmh: number | null;
  heading: number | null;
  lastFixAt: string | null;
  distanceDoneM: number;
  currentStopSeq: number | null;
  nextStopSeq: number | null;
  offRoute: boolean;
  offRouteStreak: number;
  etaNextAt: string | null;
  etaFinalAt: string | null;
}

export interface PositionInput {
  lat: number;
  lng: number;
  speedMps: number | null;
  heading: number | null;
  accuracyM: number | null;
  recordedAt: string;
}

export interface AcceptedPosition {
  lat: number;
  lng: number;
  speedKmh: number | null;
  heading: number | null;
  accuracyM: number | null;
  recordedAt: string;
}

export interface BatchResult {
  state: ProgressState;
  stops: StopState[];
  accepted: AcceptedPosition[];
  changedStopSeqs: number[];
}

export const THRESHOLDS = {
  maxAccuracyM: 100,
  offRouteM: 300,
  backOnRouteM: 150,
  offRouteStreak: 3,
  arriveM: 300,
  departM: 400,
  skipPastM: 1000,
  windowBack: 20,
  windowAhead: 2000,
  maxSpeedMps: 45,
  minAheadM: 500,
  arriveAlongM: 500,
} as const;

/** Trạng thái ngay khi bấm "Bắt đầu chuyến": đang ở điểm 0, điểm kế tiếp là 1. */
export function initialProgress(): ProgressState {
  return {
    lat: null,
    lng: null,
    speedKmh: null,
    heading: null,
    lastFixAt: null,
    distanceDoneM: 0,
    currentStopSeq: 0,
    nextStopSeq: 1,
    offRoute: false,
    offRouteStreak: 0,
    etaNextAt: null,
    etaFinalAt: null,
  };
}
