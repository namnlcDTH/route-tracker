import { describe, expect, it } from 'vitest';
import { parseLatLngName } from './latlng-name';

describe('parseLatLngName', () => {
  it('đọc "lat,lng"', () => {
    expect(parseLatLngName('11.4675130,108.8213630')).toEqual({ lat: 11.467513, lng: 108.821363 });
  });
  it('chấp nhận khoảng trắng và số âm', () => {
    expect(parseLatLngName(' -33.5 , 151.2 ')).toEqual({ lat: -33.5, lng: 151.2 });
  });
  it('từ chối tên địa điểm', () => {
    expect(parseLatLngName('989 Quang Trung, An Bình')).toBeNull();
  });
  it('từ chối toạ độ ngoài phạm vi', () => {
    expect(parseLatLngName('95,10')).toBeNull();
    expect(parseLatLngName('10,181')).toBeNull();
  });
});
