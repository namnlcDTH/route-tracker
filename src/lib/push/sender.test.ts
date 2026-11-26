import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakePushSender, getPushSender, PUSH_TIMEOUT_MS, WebPushSender } from './sender';

const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/x', p256dh: 'p', auth: 'a' };
const vapid = { publicKey: 'pub', privateKey: 'priv', subject: 'mailto:a@b.c' };

describe('WebPushSender', () => {
  it('gửi đúng tham số → ok', async () => {
    const lib = { sendNotification: vi.fn(async () => ({ statusCode: 201, body: '', headers: {} })) };
    const s = new WebPushSender(vapid, lib);
    expect(await s.send(sub, '{"a":1}')).toBe('ok');
    expect(lib.sendNotification).toHaveBeenCalledWith(
      { endpoint: sub.endpoint, keys: { p256dh: 'p', auth: 'a' } },
      '{"a":1}',
      expect.objectContaining({ vapidDetails: vapid, TTL: 3600, timeout: PUSH_TIMEOUT_MS, urgency: 'high' }),
    );
  });

  it.each([404, 410])('HTTP %i → gone', async (statusCode) => {
    const lib = { sendNotification: vi.fn(async () => Promise.reject(Object.assign(new Error('x'), { statusCode }))) };
    expect(await new WebPushSender(vapid, lib).send(sub, '{}')).toBe('gone');
  });

  it('lỗi khác → error', async () => {
    const lib = { sendNotification: vi.fn(async () => Promise.reject(new Error('timeout'))) };
    expect(await new WebPushSender(vapid, lib).send(sub, '{}')).toBe('error');
  });
});

describe('getPushSender', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('PUSH_PROVIDER=fake → FakePushSender', () => {
    vi.stubEnv('PUSH_PROVIDER', 'fake');
    expect(getPushSender()).toBeInstanceOf(FakePushSender);
  });

  it('fake bị cấm ở production', () => {
    vi.stubEnv('PUSH_PROVIDER', 'fake');
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => getPushSender()).toThrow();
  });

  it('thiếu khoá VAPID → null', () => {
    vi.stubEnv('PUSH_PROVIDER', '');
    vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', '');
    vi.stubEnv('VAPID_PRIVATE_KEY', '');
    vi.stubEnv('VAPID_SUBJECT', '');
    expect(getPushSender()).toBeNull();
  });

  it('đủ khoá → WebPushSender', () => {
    vi.stubEnv('PUSH_PROVIDER', '');
    vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'pub');
    vi.stubEnv('VAPID_PRIVATE_KEY', 'priv');
    vi.stubEnv('VAPID_SUBJECT', 'mailto:a@b.c');
    expect(getPushSender()).toBeInstanceOf(WebPushSender);
  });
});
