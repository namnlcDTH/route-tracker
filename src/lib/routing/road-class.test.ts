import { describe, expect, it } from 'vitest';
import { legRoadClasses, toRoadClass, type MapboxStep } from './road-class';

const step = (cls: string | undefined, n: number, type = 'turn'): MapboxStep => ({
  maneuver: { type },
  geometry: { coordinates: Array.from({ length: n }, (_, i) => [106 + i * 0.01, 10]) },
  intersections: [cls === undefined ? {} : { mapbox_streets_v8: { class: cls } }],
});

describe('toRoadClass', () => {
  it('giữ 4 loại chính, còn lại là other, thiếu là null', () => {
    expect(toRoadClass('motorway')).toBe('motorway');
    expect(toRoadClass('trunk')).toBe('trunk');
    expect(toRoadClass('primary')).toBe('primary');
    expect(toRoadClass('secondary')).toBe('secondary');
    expect(toRoadClass('motorway_link')).toBe('other');
    expect(toRoadClass('street')).toBe('other');
    expect(toRoadClass(undefined)).toBeNull();
  });
});

describe('legRoadClasses', () => {
  it('mỗi step chiếm (số toạ độ − 1) đoạn, bỏ step arrive', () => {
    expect(legRoadClasses([step('trunk', 3), step('motorway', 2), step(undefined, 2, 'arrive')], 3)).toEqual([
      'trunk',
      'trunk',
      'motorway',
    ]);
  });

  it('step thiếu class → null cho các đoạn của step đó', () => {
    expect(legRoadClasses([step(undefined, 2), step('primary', 2)], 2)).toEqual([null, 'primary']);
  });

  it('tổng số đoạn lệch → toàn null', () => {
    expect(legRoadClasses([step('trunk', 4)], 2)).toEqual([null, null]);
  });

  it('không có steps → toàn null', () => {
    expect(legRoadClasses(undefined, 2)).toEqual([null, null]);
    expect(legRoadClasses([], 1)).toEqual([null]);
  });
});
