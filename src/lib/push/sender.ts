import webpush from 'web-push';

export interface StoredSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export type SendResult = 'ok' | 'gone' | 'error';

export interface PushSender {
  send(sub: StoredSubscription, payload: string): Promise<SendResult>;
}

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export const PUSH_TIMEOUT_MS = 10_000;

type WebPushLib = { sendNotification: (...args: Parameters<typeof webpush.sendNotification>) => Promise<unknown> };

export class WebPushSender implements PushSender {
  constructor(
    private readonly vapid: VapidConfig,
    private readonly lib: WebPushLib = webpush,
  ) {}

  async send(sub: StoredSubscription, payload: string): Promise<SendResult> {
    try {
      await this.lib.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, {
        vapidDetails: this.vapid,
        TTL: 3600,
        timeout: PUSH_TIMEOUT_MS,
        urgency: 'high',
      });
      return 'ok';
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      return code === 404 || code === 410 ? 'gone' : 'error';
    }
  }
}

/** Không gửi gì (E2E). */
export class FakePushSender implements PushSender {
  readonly sent: { sub: StoredSubscription; payload: string }[] = [];
  async send(sub: StoredSubscription, payload: string): Promise<SendResult> {
    this.sent.push({ sub, payload });
    return 'ok';
  }
}

/** null = chưa cấu hình VAPID (bỏ qua thông báo, không làm hỏng API). */
export function getPushSender(): PushSender | null {
  if (process.env.PUSH_PROVIDER === 'fake') {
    if (process.env.NODE_ENV === 'production') throw new Error('PUSH_PROVIDER=fake không được dùng ở production');
    return new FakePushSender();
  }
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) return null;
  return new WebPushSender({ publicKey, privateKey, subject });
}
