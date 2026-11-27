import type { Place } from './types';

/** Bỏ kết quả trùng id (dịch vụ đôi khi trả một địa điểm hai lần), giữ thứ tự. */
export function uniqueById(places: Place[]): Place[] {
  const seen = new Set<string>();
  return places.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
}
