import type { RoadClass } from './types';

export interface MapboxStep {
  maneuver?: { type?: string };
  geometry?: { coordinates: unknown[] };
  intersections?: { mapbox_streets_v8?: { class?: string } }[];
}

const MAIN: readonly RoadClass[] = ['motorway', 'trunk', 'primary', 'secondary'];

export function toRoadClass(cls: string | undefined): RoadClass | null {
  if (!cls) return null;
  return (MAIN as readonly string[]).includes(cls) ? (cls as RoadClass) : 'other';
}

/**
 * Loại đường cho từng đoạn của một leg. Mỗi step (trừ 'arrive') chiếm (số toạ độ − 1) đoạn liên tiếp.
 * Nếu tổng không khớp segCount thì không đoán: trả toàn null.
 */
export function legRoadClasses(steps: MapboxStep[] | undefined, segCount: number): (RoadClass | null)[] {
  const nulls = () => new Array<RoadClass | null>(segCount).fill(null);
  if (!steps?.length) return nulls();
  const out: (RoadClass | null)[] = [];
  for (const s of steps) {
    if (s.maneuver?.type === 'arrive') continue;
    const n = (s.geometry?.coordinates.length ?? 0) - 1;
    if (n <= 0) continue;
    const cls = toRoadClass(s.intersections?.[0]?.mapbox_streets_v8?.class);
    for (let i = 0; i < n; i++) out.push(cls);
  }
  return out.length === segCount ? out : nulls();
}
