import type { TripStatus } from '@/lib/db/mappers';

export const STATUS_LABELS: Record<TripStatus, string> = {
  planned: 'Chưa đi',
  active: 'Đang chạy',
  finished: 'Đã xong',
};

export const DATE_FMT = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' });
