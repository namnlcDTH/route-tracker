import { describe, expect, it } from 'vitest';
import { isOwnerEmail, parseOwnerEmails } from './owner';

describe('OWNER_EMAILS', () => {
  it('tách dấu phẩy, bỏ khoảng trắng, không phân biệt hoa thường', () => {
    expect([...parseOwnerEmails(' A@x.com, b@Y.com ,,')]).toEqual(['a@x.com', 'b@y.com']);
  });
  it('isOwnerEmail', () => {
    expect(isOwnerEmail('B@y.com', 'a@x.com,b@y.com')).toBe(true);
    expect(isOwnerEmail('c@z.com', 'a@x.com,b@y.com')).toBe(false);
    expect(isOwnerEmail(null, 'a@x.com')).toBe(false);
    expect(isOwnerEmail('a@x.com', '')).toBe(false);
  });
});
