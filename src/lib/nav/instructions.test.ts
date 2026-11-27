import { describe, expect, it } from 'vitest';
import type { Maneuver } from '@/lib/routing/types';
import { distanceText, maneuverIcon, maneuverText, spokenText } from './instructions';

const m = (x: Partial<Maneuver>): Maneuver => ({ at: 0, type: 'turn', name: '', ...x });

describe('distanceText', () => {
  it.each([
    [30, '30 m'],
    [849, '850 m'],
    [974, '950 m'],
    [980, '1 km'],
    [1520, '1,5 km'],
    [9960, '10 km'],
    [12400, '12 km'],
    [-5, '0 m'],
  ])('%d → %s', (d, s) => expect(distanceText(d)).toBe(s));
});

describe('maneuverText', () => {
  it.each<[Partial<Maneuver>, string]>([
    [{ modifier: 'right', name: 'Lê Lợi' }, 'Rẽ phải vào Lê Lợi'],
    [{ modifier: 'slight left' }, 'Chếch trái'],
    [{ modifier: 'sharp right', name: 'A' }, 'Rẽ gắt phải vào A'],
    [{ type: 'uturn', modifier: 'uturn' }, 'Quay đầu'],
    [{ type: 'roundabout', exit: 2, name: 'Vòng xoay Dân Chủ' }, 'Vào vòng xuyến, lối ra thứ 2'],
    [{ type: 'roundabout' }, 'Vào vòng xuyến'],
    [{ type: 'exit_roundabout', name: 'B' }, 'Ra khỏi vòng xuyến vào B'],
    [{ type: 'merge', modifier: 'slight left', name: 'QL1A' }, 'Nhập vào QL1A'],
    [{ type: 'on_ramp', modifier: 'right', name: 'CT01' }, 'Lên đường dẫn bên phải vào CT01'],
    [{ type: 'off_ramp', modifier: 'slight right' }, 'Đi vào lối ra bên phải'],
    [{ type: 'fork', modifier: 'slight left', name: 'C' }, 'Giữ bên trái vào C'],
    [{ type: 'continue', modifier: 'straight', name: 'D' }, 'Đi thẳng vào D'],
    [{ type: 'new_name', name: 'E' }, 'Tiếp tục vào E'],
    [{ type: 'end_of_road', modifier: 'left', name: 'F' }, 'Cuối đường rẽ trái vào F'],
    [{ type: 'depart', name: 'G' }, 'Xuất phát theo G'],
    [{ type: 'arrive_final' }, 'Đến nơi'],
  ])('%o → %s', (x, s) => expect(maneuverText(m(x))).toBe(s));

  it('đến điểm dừng: dùng tên điểm dừng nếu có', () => {
    expect(maneuverText(m({ type: 'arrive_stop', stopSeq: 2 }), 'Kho A')).toBe('Đến điểm dừng 3: Kho A');
    expect(maneuverText(m({ type: 'arrive_stop', stopSeq: 2 }))).toBe('Đến điểm dừng 3');
    expect(maneuverText(m({ type: 'arrive_final', stopSeq: 3 }), 'Kho B')).toBe('Đến nơi: Kho B');
  });
});

describe('spokenText', () => {
  const turn = m({ modifier: 'right', name: 'Lê Lợi' });
  it('kèm khoảng cách đọc thành lời', () => {
    expect(spokenText(turn, 500)).toBe('500 mét nữa, rẽ phải vào Lê Lợi');
    expect(spokenText(turn, 1500)).toBe('1,5 ki lô mét nữa, rẽ phải vào Lê Lợi');
    expect(spokenText(turn, 2000)).toBe('2 ki lô mét nữa, rẽ phải vào Lê Lợi');
  });
  it('null → đọc ngay', () => {
    expect(spokenText(turn, null)).toBe('Rẽ phải vào Lê Lợi');
  });
});

describe('maneuverIcon', () => {
  it.each<[Partial<Maneuver>, string]>([
    [{ modifier: 'right' }, 'right'],
    [{ modifier: 'slight left' }, 'slight-left'],
    [{ modifier: 'sharp right' }, 'sharp-right'],
    [{ type: 'continue', modifier: 'straight' }, 'straight'],
    [{}, 'straight'],
    [{ type: 'uturn', modifier: 'uturn' }, 'uturn'],
    [{ type: 'roundabout' }, 'roundabout'],
    [{ type: 'exit_roundabout' }, 'roundabout'],
    [{ type: 'merge', modifier: 'slight left' }, 'merge'],
    [{ type: 'fork', modifier: 'slight right' }, 'fork-right'],
    [{ type: 'fork', modifier: 'left' }, 'fork-left'],
    [{ type: 'arrive_stop' }, 'arrive'],
    [{ type: 'arrive_final' }, 'arrive'],
    [{ type: 'depart' }, 'straight'],
  ])('%o → %s', (x, s) => expect(maneuverIcon(m(x))).toBe(s));
});
