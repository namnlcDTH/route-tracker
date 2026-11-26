import { describe, expect, it } from 'vitest';
import { decodeJwtPayload, isLocalUrl, maskEmail, maskSecret, projectRefFromUrl, redact } from './secrets';

function jwt(payload: object): string {
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc(payload)}.signature`;
}

describe('maskSecret', () => {
  it('shows the first 6 chars and the length', () => {
    expect(maskSecret('eyJhbGciOiJIUzI1NiJ9.abcdef')).toBe('eyJhbG… (27 ký tự)');
  });
  it('fully hides short values', () => {
    expect(maskSecret('short')).toBe('*** (5 ký tự)');
  });
  it('handles empty', () => {
    expect(maskSecret('')).toBe('(rỗng)');
  });
});

describe('maskEmail', () => {
  it('keeps two chars of the local part and the domain', () => {
    expect(maskEmail('hoang@duytangroup.com')).toBe('ho***@duytangroup.com');
  });
  it('handles very short local parts', () => {
    expect(maskEmail('a@x.vn')).toBe('a***@x.vn');
  });
  it('handles strings without @', () => {
    expect(maskEmail('nobody')).toBe('no***');
  });
});

describe('redact', () => {
  it('replaces every occurrence of each secret with its mask', () => {
    const s = 'abcdefghijklmnop';
    expect(redact(`token=${s}&again=${s}`, [s])).toBe(`token=${maskSecret(s)}&again=${maskSecret(s)}`);
  });
  it('ignores empty / short secrets', () => {
    expect(redact('a b c', ['', 'b'])).toBe('a b c');
  });
});

describe('decodeJwtPayload', () => {
  it('decodes the base64url payload without verifying', () => {
    expect(decodeJwtPayload(jwt({ role: 'anon', ref: 'abc' }))).toEqual({ role: 'anon', ref: 'abc' });
  });
  it('returns null for non-JWT strings', () => {
    expect(decodeJwtPayload('sb_publishable_xxx')).toBeNull();
    expect(decodeJwtPayload('a.!!!.c')).toBeNull();
    expect(decodeJwtPayload(`a.${Buffer.from('[1]').toString('base64url')}.c`)).toBeNull();
  });
});

describe('projectRefFromUrl', () => {
  it('extracts the ref from a hosted Supabase URL', () => {
    expect(projectRefFromUrl('https://abcdefgh.supabase.co')).toBe('abcdefgh');
    expect(projectRefFromUrl('https://abcdefgh.supabase.co/auth/v1')).toBe('abcdefgh');
  });
  it('returns null for custom domains, local and invalid URLs', () => {
    expect(projectRefFromUrl('https://api.example.com')).toBeNull();
    expect(projectRefFromUrl('http://127.0.0.1:54321')).toBeNull();
    expect(projectRefFromUrl('not a url')).toBeNull();
  });
});

describe('isLocalUrl', () => {
  it('detects localhost and loopback hosts', () => {
    expect(isLocalUrl('http://127.0.0.1:54321')).toBe(true);
    expect(isLocalUrl('http://localhost:3000')).toBe(true);
    expect(isLocalUrl('http://[::1]:3000')).toBe(true);
    expect(isLocalUrl('https://abc.supabase.co')).toBe(false);
    expect(isLocalUrl('')).toBe(false);
  });
});
