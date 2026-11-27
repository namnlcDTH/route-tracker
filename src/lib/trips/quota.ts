/** Số chuyến mặc định một người được tạo trong 24 giờ (mỗi chuyến gọi Mapbox một lần, có tính phí). */
export const DEFAULT_DAILY_TRIP_LIMIT = 20;

/** Đọc TRIP_CREATE_DAILY_LIMIT: số nguyên ≥ 0; 0 = không giới hạn; sai định dạng → mặc định. */
export function dailyTripLimit(raw: string | undefined = process.env.TRIP_CREATE_DAILY_LIMIT): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_DAILY_TRIP_LIMIT;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_DAILY_TRIP_LIMIT;
}

export function isOverDailyLimit(createdLast24h: number, limit: number): boolean {
  return limit > 0 && createdLast24h >= limit;
}
