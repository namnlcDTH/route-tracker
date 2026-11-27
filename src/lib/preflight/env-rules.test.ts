import { describe, expect, it } from 'vitest';
import { resolveTarget, validateEnv } from './env-rules';

const base = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://abcdefgh.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiJ9.anon.sig',
  SUPABASE_SERVICE_ROLE_KEY: 'eyJhbGciOiJIUzI1NiJ9.service.sig',
  MAPBOX_ACCESS_TOKEN: 'pk.eyJ1IjoiYWJjIn0.xyz',
  NEXT_PUBLIC_APP_URL: 'https://tracker.example.com',
};
const VAPID = {
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'BPublicKeyPublicKeyPublicKey',
  VAPID_PRIVATE_KEY: 'privateprivateprivate',
  VAPID_SUBJECT: 'mailto:ops@example.com',
};

const find = (r: ReturnType<typeof validateEnv>, name: string) => r.find((x) => x.name === name);
const fails = (r: ReturnType<typeof validateEnv>) => r.filter((x) => x.status === 'fail').map((x) => x.name);

describe('resolveTarget', () => {
  it('uses the explicit flag when given', () => {
    expect(resolveTarget('local', 'https://abc.supabase.co')).toBe('local');
    expect(resolveTarget('production', 'http://127.0.0.1:54321')).toBe('production');
  });
  it('defaults to local for loopback Supabase URLs, production otherwise', () => {
    expect(resolveTarget(undefined, 'http://127.0.0.1:54321')).toBe('local');
    expect(resolveTarget(undefined, 'http://localhost:54321')).toBe('local');
    expect(resolveTarget(undefined, 'https://abc.supabase.co')).toBe('production');
    expect(resolveTarget(undefined, undefined)).toBe('production');
  });
});

describe('validateEnv', () => {
  it('passes a complete production env (warning only for missing Web Push)', () => {
    const r = validateEnv(base, 'production');
    expect(fails(r)).toEqual([]);
    expect(find(r, 'Web Push (VAPID)')?.status).toBe('warn');
    expect(find(r, 'Web Push (VAPID)')?.detail).toContain('GĐ3');
  });

  it('fails each missing required variable', () => {
    const r = validateEnv({}, 'production');
    for (const k of Object.keys(base)) expect(fails(r)).toContain(k);
  });

  it('treats whitespace-only values as missing', () => {
    expect(fails(validateEnv({ ...base, MAPBOX_ACCESS_TOKEN: '   ' }, 'production'))).toContain('MAPBOX_ACCESS_TOKEN');
  });

  it('BLOCKED_EMAILS is optional but must hold valid addresses', () => {
    expect(find(validateEnv(base, 'production'), 'BLOCKED_EMAILS')?.status).toBe('ok');
    const r = validateEnv({ ...base, BLOCKED_EMAILS: 'spam@example.com, not-an-email' }, 'production');
    expect(find(r, 'BLOCKED_EMAILS')?.status).toBe('fail');
  });

  it('TRIP_CREATE_DAILY_LIMIT: integer ≥ 0, 0 warns (unlimited)', () => {
    expect(find(validateEnv(base, 'production'), 'TRIP_CREATE_DAILY_LIMIT')?.status).toBe('ok');
    expect(find(validateEnv({ ...base, TRIP_CREATE_DAILY_LIMIT: '10' }, 'production'), 'TRIP_CREATE_DAILY_LIMIT')?.status).toBe('ok');
    expect(find(validateEnv({ ...base, TRIP_CREATE_DAILY_LIMIT: '0' }, 'production'), 'TRIP_CREATE_DAILY_LIMIT')?.status).toBe('warn');
    expect(find(validateEnv({ ...base, TRIP_CREATE_DAILY_LIMIT: 'x' }, 'production'), 'TRIP_CREATE_DAILY_LIMIT')?.status).toBe('fail');
  });

  it('never prints secret values', () => {
    const r = validateEnv({ ...base, ...VAPID }, 'production');
    const out = JSON.stringify(r);
    expect(out).not.toContain(base.SUPABASE_SERVICE_ROLE_KEY);
    expect(out).not.toContain(base.MAPBOX_ACCESS_TOKEN);
    expect(out).not.toContain(VAPID.VAPID_PRIVATE_KEY);
  });

  describe('production target', () => {
    it('requires https and a non-localhost APP_URL', () => {
      expect(find(validateEnv({ ...base, NEXT_PUBLIC_APP_URL: 'http://tracker.example.com' }, 'production'), 'NEXT_PUBLIC_APP_URL')?.status).toBe('fail');
      expect(find(validateEnv({ ...base, NEXT_PUBLIC_APP_URL: 'https://localhost:3000' }, 'production'), 'NEXT_PUBLIC_APP_URL')?.status).toBe('fail');
      expect(find(validateEnv({ ...base, NEXT_PUBLIC_APP_URL: 'nope' }, 'production'), 'NEXT_PUBLIC_APP_URL')?.status).toBe('fail');
    });

    it('requires an https, non-local Supabase URL', () => {
      expect(fails(validateEnv({ ...base, NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321' }, 'production'))).toContain('NEXT_PUBLIC_SUPABASE_URL');
    });

    it('fails when ROUTING_PROVIDER or PUSH_PROVIDER is set', () => {
      const r = validateEnv({ ...base, ROUTING_PROVIDER: 'fake', PUSH_PROVIDER: 'fake' }, 'production');
      expect(fails(r)).toEqual(expect.arrayContaining(['ROUTING_PROVIDER', 'PUSH_PROVIDER']));
    });

    it('passes when ROUTING_PROVIDER / PUSH_PROVIDER are unset', () => {
      const r = validateEnv(base, 'production');
      expect(find(r, 'ROUTING_PROVIDER')?.status).toBe('ok');
      expect(find(r, 'PUSH_PROVIDER')?.status).toBe('ok');
    });
  });

  describe('local target', () => {
    const local = {
      ...base,
      NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
      NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
      MAPBOX_ACCESS_TOKEN: '',
      ROUTING_PROVIDER: 'fake',
    };

    it('tolerates http URLs, the fake provider and a missing Mapbox token as warnings', () => {
      const r = validateEnv(local, 'local');
      expect(fails(r)).toEqual([]);
      expect(find(r, 'NEXT_PUBLIC_APP_URL')?.status).toBe('warn');
      expect(find(r, 'ROUTING_PROVIDER')?.status).toBe('warn');
      expect(find(r, 'MAPBOX_ACCESS_TOKEN')?.status).toBe('warn');
    });

    it('still fails a missing Mapbox token without the fake provider', () => {
      expect(fails(validateEnv({ ...local, ROUTING_PROVIDER: '' }, 'local'))).toContain('MAPBOX_ACCESS_TOKEN');
    });
  });

  describe('VAPID trio', () => {
    it('passes when all three are set with a mailto: or https: subject', () => {
      expect(find(validateEnv({ ...base, ...VAPID }, 'production'), 'Web Push (VAPID)')?.status).toBe('ok');
      expect(
        find(validateEnv({ ...base, ...VAPID, VAPID_SUBJECT: 'https://tracker.example.com' }, 'production'), 'Web Push (VAPID)')?.status,
      ).toBe('ok');
    });

    it('fails when only some are set, naming the missing ones', () => {
      const r = validateEnv({ ...base, VAPID_PRIVATE_KEY: 'x' }, 'production');
      const v = find(r, 'Web Push (VAPID)');
      expect(v?.status).toBe('fail');
      expect(v?.detail).toContain('NEXT_PUBLIC_VAPID_PUBLIC_KEY');
      expect(v?.detail).toContain('VAPID_SUBJECT');
    });

    it('fails a subject that is neither mailto: nor https:', () => {
      const r = validateEnv({ ...base, ...VAPID, VAPID_SUBJECT: 'ops@example.com' }, 'production');
      expect(find(r, 'Web Push (VAPID)')?.status).toBe('fail');
    });
  });
});
