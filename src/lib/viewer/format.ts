const HM = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export const hhmm = (iso: string) => HM.format(new Date(iso));

/** Số km kiểu Việt Nam (dấu phẩy thập phân): 12345 → "12,3". */
export const kmNum = (m: number, digits = 1) => (m / 1000).toFixed(digits).replace('.', ',');

export const kmText = (m: number) => `${kmNum(m)} km`;

export function durationText(seconds: number): string {
  const total = Math.max(0, Math.round(seconds / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m} phút`;
  return m === 0 ? `${h} giờ` : `${h} giờ ${m} phút`;
}

export const SIGNAL_LOST_S = 180;

export function signalText(lastFixAt: string | null, nowMs: number): { text: string; lost: boolean } {
  if (!lastFixAt) return { text: 'Chưa nhận được vị trí', lost: false };
  const age = Math.max(0, Math.round((nowMs - Date.parse(lastFixAt)) / 1000));
  if (age > SIGNAL_LOST_S) return { text: `Mất tín hiệu từ ${hhmm(lastFixAt)}`, lost: true };
  return { text: `Cập nhật ${age} giây trước`, lost: false };
}
