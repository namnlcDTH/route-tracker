import { describe, expect, it } from 'vitest';
import { checkKeyKinds } from './keys';

function jwt(payload: object): string {
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc(payload)}.signature`;
}

const URL_HOSTED = 'https://abcdefgh.supabase.co';
const anon = jwt({ iss: 'supabase', ref: 'abcdefgh', role: 'anon' });
const service = jwt({ iss: 'supabase', ref: 'abcdefgh', role: 'service_role' });

const statuses = (r: ReturnType<typeof checkKeyKinds>) => r.map((x) => x.status);

describe('checkKeyKinds', () => {
  it('passes for legacy JWT keys of the right roles and project', () => {
    const r = checkKeyKinds({ url: URL_HOSTED, anonKey: anon, serviceKey: service });
    expect(statuses(r)).not.toContain('fail');
    expect(statuses(r)).not.toContain('warn');
    expect(r[0].name).toBe('NEXT_PUBLIC_SUPABASE_ANON_KEY');
    expect(r[0].detail).toContain('role=anon');
    expect(r[1].detail).toContain('role=service_role');
  });

  it('accepts local demo keys without a ref', () => {
    const r = checkKeyKinds({
      url: 'http://127.0.0.1:54321',
      anonKey: jwt({ iss: 'supabase-demo', role: 'anon' }),
      serviceKey: jwt({ iss: 'supabase-demo', role: 'service_role' }),
    });
    expect(statuses(r)).not.toContain('fail');
  });

  it('fails when keys are swapped', () => {
    const r = checkKeyKinds({ url: URL_HOSTED, anonKey: service, serviceKey: anon });
    expect(statuses(r).filter((s) => s === 'fail').length).toBeGreaterThanOrEqual(2);
  });

  it('fails when the ref does not match the project URL', () => {
    const other = jwt({ iss: 'supabase', ref: 'zzzzzzzz', role: 'service_role' });
    const r = checkKeyKinds({ url: URL_HOSTED, anonKey: anon, serviceKey: other });
    expect(r.some((x) => x.status === 'fail' && x.detail.includes('zzzzzzzz'))).toBe(true);
  });

  it('fails when the iss URL points to a different project', () => {
    const other = jwt({ iss: 'https://zzzzzzzz.supabase.co/auth/v1', role: 'anon' });
    const r = checkKeyKinds({ url: URL_HOSTED, anonKey: other, serviceKey: service });
    expect(r.some((x) => x.status === 'fail')).toBe(true);
  });

  it('fails when anon and service keys belong to different projects (custom domain)', () => {
    const r = checkKeyKinds({
      url: 'https://api.example.com',
      anonKey: jwt({ ref: 'aaaa', role: 'anon' }),
      serviceKey: jwt({ ref: 'bbbb', role: 'service_role' }),
    });
    expect(r.some((x) => x.status === 'fail')).toBe(true);
  });

  it('warns for new-style publishable / secret keys', () => {
    const r = checkKeyKinds({ url: URL_HOSTED, anonKey: 'sb_publishable_abc123xyz', serviceKey: 'sb_secret_abc123xyz' });
    expect(statuses(r)).toEqual(['warn', 'warn']);
    expect(r[0].detail).toContain('Legacy');
  });

  it('fails when a new-style secret key is used as anon key and vice versa', () => {
    const r = checkKeyKinds({ url: URL_HOSTED, anonKey: 'sb_secret_abc123xyz', serviceKey: 'sb_publishable_abc123xyz' });
    expect(statuses(r)).toEqual(['fail', 'fail']);
  });

  it('fails for undecodable keys and never echoes the full key', () => {
    const r = checkKeyKinds({ url: URL_HOSTED, anonKey: 'garbage-value-123456', serviceKey: service });
    expect(r[0].status).toBe('fail');
    expect(JSON.stringify(r)).not.toContain('garbage-value-123456');
    expect(JSON.stringify(r)).not.toContain(service);
  });

  it('fails for missing keys', () => {
    const r = checkKeyKinds({ url: URL_HOSTED, anonKey: '', serviceKey: '' });
    expect(statuses(r)).toEqual(['fail', 'fail']);
  });
});
