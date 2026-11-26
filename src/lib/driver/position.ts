import type { PositionInput } from '@/lib/progress/types';

export interface CoordsLike {
  latitude: number;
  longitude: number;
  speed: number | null;
  heading: number | null;
  accuracy: number | null;
}

const MAX_SPEED_MPS = 100;
const finite = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

/** Chuẩn hoá một fix GPS thành PositionInput hợp lệ với schema máy chủ; null nếu không dùng được. */
export function toPositionInput(coords: CoordsLike, timestampMs: number): PositionInput | null {
  const { latitude: lat, longitude: lng } = coords;
  if (!finite(lat) || !finite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (!finite(timestampMs)) return null;
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) return null;

  const speed = coords.speed;
  const heading = coords.heading;
  const accuracy = coords.accuracy;
  return {
    lat,
    lng,
    speedMps: finite(speed) && speed >= 0 ? Math.min(speed, MAX_SPEED_MPS) : null,
    heading: finite(heading) && heading >= 0 && heading <= 360 ? heading : null,
    accuracyM: finite(accuracy) && accuracy >= 0 ? accuracy : null,
    recordedAt: date.toISOString(),
  };
}
