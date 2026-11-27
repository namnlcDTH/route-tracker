import { describe, expect, it } from 'vitest';
import { DEFAULT_DAILY_TRIP_LIMIT, dailyTripLimit, isOverDailyLimit } from './quota';

describe('giới hạn tạo chuyến mỗi ngày', () => {
  it('đọc TRIP_CREATE_DAILY_LIMIT', () => {
    expect(dailyTripLimit(undefined)).toBe(DEFAULT_DAILY_TRIP_LIMIT);
    expect(dailyTripLimit('')).toBe(DEFAULT_DAILY_TRIP_LIMIT);
    expect(dailyTripLimit('5')).toBe(5);
    expect(dailyTripLimit('0')).toBe(0);
    expect(dailyTripLimit('-3')).toBe(DEFAULT_DAILY_TRIP_LIMIT);
    expect(dailyTripLimit('abc')).toBe(DEFAULT_DAILY_TRIP_LIMIT);
    expect(dailyTripLimit('2.5')).toBe(DEFAULT_DAILY_TRIP_LIMIT);
  });

  it('chặn khi đã đạt giới hạn; 0 = không giới hạn', () => {
    expect(isOverDailyLimit(4, 5)).toBe(false);
    expect(isOverDailyLimit(5, 5)).toBe(true);
    expect(isOverDailyLimit(1000, 0)).toBe(false);
  });
});
