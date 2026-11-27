import { describe, expect, it } from 'vitest';
import { forwardedClientHeaders } from './client-headers';

const from = (h: Record<string, string>) => (name: string) => h[name] ?? null;

describe('forwardedClientHeaders', () => {
  it('chuyển User-Agent và IP đầu tiên của x-forwarded-for', () => {
    expect(forwardedClientHeaders(from({ 'user-agent': 'UA/1', 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }))).toEqual({
      'User-Agent': 'UA/1',
      'X-Forwarded-For': '203.0.113.7',
    });
  });

  it('dùng x-real-ip khi không có x-forwarded-for', () => {
    expect(forwardedClientHeaders(from({ 'x-real-ip': '198.51.100.2' }))).toEqual({ 'X-Forwarded-For': '198.51.100.2' });
  });

  it('không có header nào thì không thêm gì', () => {
    expect(forwardedClientHeaders(from({}))).toEqual({});
  });

  it('cắt User-Agent quá dài', () => {
    expect(forwardedClientHeaders(from({ 'user-agent': 'x'.repeat(2000) }))['User-Agent']).toHaveLength(512);
  });
});
