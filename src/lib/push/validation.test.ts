import { describe, expect, it } from 'vitest';
import { subscribeBody, unsubscribeBody } from './validation';

describe('subscribeBody', () => {
  it('nhận PushSubscription.toJSON()', () => {
    const r = subscribeBody.safeParse({ endpoint: 'https://fcm.googleapis.com/x', expirationTime: null, keys: { p256dh: 'p', auth: 'a' } });
    expect(r.success).toBe(true);
  });
  it.each([
    [{ endpoint: 'nope', keys: { p256dh: 'p', auth: 'a' } }],
    [{ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: '', auth: 'a' } }],
    [{ endpoint: 'https://fcm.googleapis.com/x' }],
    [null],
  ])('từ chối %o', (body) => expect(subscribeBody.safeParse(body).success).toBe(false));
});

describe('unsubscribeBody', () => {
  it('cần endpoint URL', () => {
    expect(unsubscribeBody.safeParse({ endpoint: 'https://fcm.googleapis.com/x' }).success).toBe(true);
    expect(unsubscribeBody.safeParse({}).success).toBe(false);
  });
});
