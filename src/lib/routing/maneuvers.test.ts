import { describe, expect, it } from 'vitest';
import { buildManeuvers, type ManeuverLeg } from './maneuvers';

/** Bước có n đoạn (n+1 toạ độ). */
const geom = (n: number) => ({ coordinates: Array.from({ length: n + 1 }, (_, i) => [i, 0]) });

const twoLegs: ManeuverLeg[] = [
  {
    steps: [
      { maneuver: { type: 'depart' }, name: 'Nguyễn Huệ', geometry: geom(2) },
      {
        maneuver: { type: 'turn', modifier: 'right' },
        name: 'Lê Lợi',
        geometry: geom(3),
        intersections: [{}, { lanes: [{ valid: false, indications: ['left'] }, { valid: true, indications: ['straight', 'right'] }] }],
      },
      { maneuver: { type: 'arrive' }, name: 'Lê Lợi', geometry: geom(0) },
    ],
  },
  {
    steps: [
      { maneuver: { type: 'depart' }, name: 'Lê Lợi', geometry: geom(1) },
      { maneuver: { type: 'merge', modifier: 'slight left' }, name: '', ref: 'QL1A', geometry: geom(4) },
      { maneuver: { type: 'arrive' }, name: '', ref: 'QL1A', geometry: geom(0) },
    ],
  },
];

describe('buildManeuvers', () => {
  it('đánh chỉ số toạ độ theo số đoạn của từng bước, gộp depart chặng sau vào arrive_stop', () => {
    expect(buildManeuvers(twoLegs, 10)).toEqual([
      { at: 0, type: 'depart', name: 'Nguyễn Huệ' },
      {
        at: 2,
        type: 'turn',
        modifier: 'right',
        name: 'Lê Lợi',
      },
      { at: 5, type: 'arrive_stop', name: 'Lê Lợi', stopSeq: 1 },
      { at: 6, type: 'merge', modifier: 'slight left', name: 'QL1A' },
      { at: 10, type: 'arrive_final', name: 'QL1A', stopSeq: 2 },
    ]);
  });

  it('làn đường lấy từ giao lộ cuối có lanes của bước trước thao tác', () => {
    const legs: ManeuverLeg[] = [
      {
        steps: [
          {
            maneuver: { type: 'depart' },
            name: 'A',
            geometry: geom(2),
            intersections: [{ lanes: [{ valid: true, indications: ['straight'] }] }, { lanes: [{ valid: true, indications: ['right'] }, { valid: false, indications: ['left'] }] }],
          },
          { maneuver: { type: 'turn', modifier: 'right' }, name: 'B', geometry: geom(1) },
          { maneuver: { type: 'arrive' }, name: 'B', geometry: geom(0) },
        ],
      },
    ];
    const m = buildManeuvers(legs, 3)!;
    expect(m[1].lanes).toEqual([
      { valid: true, indications: ['right'] },
      { valid: false, indications: ['left'] },
    ]);
    expect(m[0].lanes).toBeUndefined();
  });

  it('chuẩn hoá loại thao tác', () => {
    const legs: ManeuverLeg[] = [
      {
        steps: [
          { maneuver: { type: 'depart' }, name: '', geometry: geom(1) },
          { maneuver: { type: 'rotary', exit: 2 }, name: 'Vòng xoay', geometry: geom(1) },
          { maneuver: { type: 'turn', modifier: 'uturn' }, name: '', geometry: geom(1) },
          { maneuver: { type: 'something new', modifier: 'weird' }, name: 'X', geometry: geom(1) },
          { maneuver: { type: 'arrive' }, name: '', geometry: geom(0) },
        ],
      },
    ];
    const m = buildManeuvers(legs, 4)!;
    expect(m[1]).toEqual({ at: 1, type: 'roundabout', exit: 2, name: 'Vòng xoay' });
    expect(m[2]).toEqual({ at: 2, type: 'uturn', modifier: 'uturn', name: '' });
    expect(m[3]).toEqual({ at: 3, type: 'turn', name: 'X' });
  });

  it('số đoạn không khớp → không đoán', () => {
    expect(buildManeuvers(twoLegs, 11)).toBeUndefined();
  });

  it('không có steps → undefined', () => {
    expect(buildManeuvers([{}, {}], 4)).toBeUndefined();
  });
});
