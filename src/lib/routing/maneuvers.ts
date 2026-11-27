import type { Lane, Maneuver, ManeuverModifier, ManeuverType } from './types';

/** Phần của step Mapbox cần cho dẫn đường. */
export interface ManeuverStep {
  maneuver?: { type?: string; modifier?: string; exit?: number };
  name?: string;
  ref?: string;
  geometry?: { coordinates: unknown[] };
  intersections?: { lanes?: { valid?: boolean; indications?: string[] }[] }[];
}

export interface ManeuverLeg {
  steps?: ManeuverStep[];
}

const TYPES: Record<string, ManeuverType> = {
  depart: 'depart',
  turn: 'turn',
  continue: 'continue',
  merge: 'merge',
  'on ramp': 'on_ramp',
  'off ramp': 'off_ramp',
  fork: 'fork',
  'end of road': 'end_of_road',
  roundabout: 'roundabout',
  rotary: 'roundabout',
  'roundabout turn': 'turn',
  'exit roundabout': 'exit_roundabout',
  'exit rotary': 'exit_roundabout',
  'new name': 'new_name',
  notification: 'notification',
};

const MODIFIERS: readonly ManeuverModifier[] = [
  'uturn',
  'sharp right',
  'right',
  'slight right',
  'straight',
  'slight left',
  'left',
  'sharp left',
];

function toModifier(m: string | undefined): ManeuverModifier | undefined {
  return (MODIFIERS as readonly string[]).includes(m ?? '') ? (m as ManeuverModifier) : undefined;
}

function lastLanes(step: ManeuverStep | undefined): Lane[] | undefined {
  const withLanes = (step?.intersections ?? []).filter((i) => i.lanes?.length);
  const lanes = withLanes[withLanes.length - 1]?.lanes;
  if (!lanes) return undefined;
  return lanes.map((l) => ({ indications: [...(l.indications ?? [])], valid: Boolean(l.valid) }));
}

/**
 * Tách các thao tác dẫn đường từ steps của Mapbox. Mỗi step (trừ 'arrive') chiếm (số toạ độ − 1) đoạn liên tiếp,
 * nên điểm bắt đầu của step là chỉ số toạ độ của thao tác. depart của các chặng sau trùng chỗ với arrive_stop nên bỏ.
 * Tổng số đoạn không khớp segCount → undefined (không đoán).
 */
export function buildManeuvers(legs: ManeuverLeg[], segCount: number): Maneuver[] | undefined {
  if (!legs.some((l) => l.steps?.length)) return undefined;
  const out: Maneuver[] = [];
  let at = 0;
  for (let li = 0; li < legs.length; li++) {
    const steps = legs[li].steps ?? [];
    const finalLeg = li === legs.length - 1;
    for (let si = 0; si < steps.length; si++) {
      const s = steps[si];
      const name = s.name || s.ref || '';
      const rawType = s.maneuver?.type ?? '';
      if (rawType === 'arrive') {
        out.push({ at, type: finalLeg ? 'arrive_final' : 'arrive_stop', name, stopSeq: li + 1 });
        continue;
      }
      if (!(rawType === 'depart' && li > 0)) {
        const modifier = toModifier(s.maneuver?.modifier);
        let type: ManeuverType = TYPES[rawType] ?? 'turn';
        if (type === 'turn' && modifier === 'uturn') type = 'uturn';
        const m: Maneuver = { at, type, name };
        if (modifier) m.modifier = modifier;
        if (typeof s.maneuver?.exit === 'number') m.exit = s.maneuver.exit;
        const lanes = si > 0 ? lastLanes(steps[si - 1]) : undefined;
        if (lanes) m.lanes = lanes;
        out.push(m);
      }
      const n = (s.geometry?.coordinates.length ?? 0) - 1;
      if (n > 0) at += n;
    }
  }
  return at === segCount ? out : undefined;
}
