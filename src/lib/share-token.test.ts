import { describe, expect, it } from 'vitest';
import { isShareToken, newShareToken } from './share-token';

describe('newShareToken', () => {
  it('22 ký tự base64url (128 bit)', () => {
    const t = newShareToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(isShareToken(t)).toBe(true);
  });
  it('không trùng', () => {
    const set = new Set(Array.from({ length: 1000 }, newShareToken));
    expect(set.size).toBe(1000);
  });
  it('isShareToken từ chối chuỗi sai dạng', () => {
    expect(isShareToken('abc')).toBe(false);
    expect(isShareToken('../../etc/passwd/aaaaaa')).toBe(false);
  });
});
