import { describe, expect, it } from 'vitest';
import { canUseApp, isBlockedEmail, parseEmailList } from './access';

const CONFIRMED = '2026-11-27T00:00:00Z';

describe('quyền dùng ứng dụng', () => {
  it('parseEmailList chuẩn hoá và bỏ phần tử rỗng', () => {
    expect([...parseEmailList(' A@x.com, b@Y.com ,,')]).toEqual(['a@x.com', 'b@y.com']);
    expect(parseEmailList(undefined).size).toBe(0);
  });

  it('mọi Gmail đã xác minh đều dùng được khi không chặn ai', () => {
    expect(canUseApp({ email: 'ai.do@gmail.com', email_confirmed_at: CONFIRMED }, '')).toBe(true);
  });

  it('email trong BLOCKED_EMAILS bị từ chối (không phân biệt hoa thường)', () => {
    expect(isBlockedEmail('Spam@Gmail.com', 'spam@gmail.com')).toBe(true);
    expect(canUseApp({ email: 'spam@gmail.com', email_confirmed_at: CONFIRMED }, 'x@y.com, SPAM@gmail.com')).toBe(false);
  });

  it('chưa xác minh email hoặc không có email → không dùng được', () => {
    expect(canUseApp({ email: 'a@gmail.com', email_confirmed_at: null }, '')).toBe(false);
    expect(canUseApp({ email: null, email_confirmed_at: CONFIRMED }, '')).toBe(false);
    expect(canUseApp(null, '')).toBe(false);
  });
});
