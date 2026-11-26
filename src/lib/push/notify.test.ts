import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StopState } from '@/lib/progress/types';
import type { TripEvent } from './events';
import { notifyTripFinishedWith, notifyTripStartedWith, notifyTripWith, type NotifyDeps } from './notify';
import { FakePushSender, type SendResult } from './sender';

const trip = { id: 'trip-1', title: 'Về quê', share_token: 'TOKEN', total_duration_s: 3600 };
const stops: StopState[] = [0, 1, 2].map((seq) => ({
  seq,
  lat: 10,
  lng: 106,
  plannedDwellMin: seq === 1 ? 30 : 0,
  routeIndex: seq,
  arrivedAt: null,
  departedAt: null,
}));
const AT = '2026-12-01T01:30:00.000Z';
const arrive1: TripEvent = { type: 'arrive', key: 'arrive:1', seq: 1, at: AT };

function deps(over: Partial<NotifyDeps> = {}) {
  const claimed = new Set<string>();
  const sender = new FakePushSender();
  const d: NotifyDeps & { sender: FakePushSender; deleted: string[]; deletedTrips: string[] } = {
    sender,
    deleted: [],
    deletedTrips: [],
    appUrl: 'https://app.example',
    claimEvent: vi.fn(async (_t: string, key: string) => (claimed.has(key) ? false : (claimed.add(key), true))),
    hasEvent: vi.fn(async (_t: string, key: string) => claimed.has(key)),
    listSubscriptions: vi.fn(async () => [
      { id: 's1', endpoint: 'https://fcm.googleapis.com/1', p256dh: 'p', auth: 'a' },
      { id: 's2', endpoint: 'https://fcm.googleapis.com/2', p256dh: 'p', auth: 'a' },
    ]),
    deleteSubscriptionById: vi.fn(async (id: string) => void d.deleted.push(id)),
    deleteTripSubscriptions: vi.fn(async (id: string) => void d.deletedTrips.push(id)),
    getStops: vi.fn(async () => stops),
    stopNames: vi.fn(async () => ['A', 'B', 'C']),
    ...over,
  } as never;
  return d;
}

describe('notifyTripWith', () => {
  let d: ReturnType<typeof deps>;
  beforeEach(() => {
    d = deps();
  });

  it('gửi cho mọi đăng ký, payload JSON có url người thân', async () => {
    await notifyTripWith(d, trip, [arrive1]);
    expect(d.sender.sent).toHaveLength(2);
    expect(JSON.parse(d.sender.sent[0].payload)).toEqual({
      title: 'Về quê',
      body: 'Đã đến B lúc 08:30.',
      url: 'https://app.example/t/TOKEN',
      tag: 'trip-trip-1',
    });
  });

  it('sự kiện đã gửi (nhật ký trùng) → không gửi lại', async () => {
    await notifyTripWith(d, trip, [arrive1]);
    await notifyTripWith(d, trip, [arrive1]);
    expect(d.sender.sent).toHaveLength(2);
  });

  it('đăng ký hết hạn (gone) bị xoá', async () => {
    const sender = { send: vi.fn(async (s: { endpoint: string }): Promise<SendResult> => (s.endpoint.endsWith('/2') ? 'gone' : 'ok')) };
    const dd = deps({ sender });
    await notifyTripWith(dd, trip, [arrive1]);
    expect(dd.deleted).toEqual(['s2']);
  });

  it('không có sender (thiếu VAPID) → không ghi nhật ký, không ném lỗi', async () => {
    const dd = deps({ sender: null });
    await notifyTripWith(dd, trip, [arrive1]);
    expect(dd.claimEvent).not.toHaveBeenCalled();
  });

  it('lỗi CSDL không ném ra ngoài', async () => {
    const dd = deps({ listSubscriptions: vi.fn(async () => Promise.reject(new Error('db down'))) });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(notifyTripWith(dd, trip, [arrive1])).resolves.toBeUndefined();
    spy.mockRestore();
  });

  it('không có người nhận → không ghi nhật ký; lần sau có người nhận vẫn gửi', async () => {
    const subs = [{ id: 's1', endpoint: 'https://fcm.googleapis.com/1', p256dh: 'p', auth: 'a' }];
    let list: typeof subs = [];
    const dd = deps({ listSubscriptions: vi.fn(async () => list) });
    await notifyTripWith(dd, trip, [arrive1]);
    expect(dd.claimEvent).not.toHaveBeenCalled();
    list = subs;
    await notifyTripWith(dd, trip, [arrive1]);
    expect(dd.sender.sent).toHaveLength(1);
  });

  it('claimEvent ném lỗi ở sự kiện 1 vẫn gửi sự kiện 2', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const base = deps();
    const dd = deps({
      claimEvent: vi.fn(async (_t: string, key: string) => {
        if (key === 'arrive:1') throw new Error('db');
        return base.claimEvent(_t, key);
      }),
    });
    const arrive2: TripEvent = { type: 'arrive', key: 'arrive:2', seq: 2, at: AT };
    await notifyTripWith(dd, trip, [arrive1, arrive2]);
    expect(dd.sender.sent).toHaveLength(2);
    expect(JSON.parse(dd.sender.sent[0].payload).body).toContain('C');
    spy.mockRestore();
  });

  it('danh sách rỗng → không làm gì', async () => {
    await notifyTripWith(d, trip, []);
    expect(d.claimEvent).not.toHaveBeenCalled();
  });
});

describe('notifyTripStartedWith', () => {
  it('ETA = bắt đầu + thời gian chạy + nghỉ điểm giữa', async () => {
    const d = deps();
    await notifyTripStartedWith(d, trip, AT);
    // 08:30 + 60 phút chạy + 30 phút nghỉ = 10:00
    expect(JSON.parse(d.sender.sent[0].payload).body).toBe('Đã khởi hành lúc 08:30. Dự kiến đến nơi 10:00.');
  });
});

describe('notifyTripFinishedWith', () => {
  it('điểm cuối chưa đến → gửi finish, rồi xoá đăng ký', async () => {
    const d = deps();
    await notifyTripFinishedWith(d, trip, AT);
    expect(JSON.parse(d.sender.sent[0].payload).body).toBe('Chuyến đi đã kết thúc lúc 08:30.');
    expect(d.deletedTrips).toEqual(['trip-1']);
  });

  it('điểm cuối đã đến nhưng chưa có nhật ký (lô vị trí chưa gửi kịp) → gửi arrive_final', async () => {
    const withArrived = stops.map((s) => (s.seq === 2 ? { ...s, arrivedAt: AT } : s));
    const d = deps({ getStops: vi.fn(async () => withArrived) });
    await notifyTripFinishedWith(d, trip, AT);
    expect(d.sender.sent).toHaveLength(2);
    expect(d.claimEvent).toHaveBeenCalledWith('trip-1', 'arrive_final');
    expect(d.deletedTrips).toEqual(['trip-1']);
  });

  it('đã báo đến nơi (nhật ký) → không gửi lại, vẫn xoá đăng ký', async () => {
    const withArrived = stops.map((s) => (s.seq === 2 ? { ...s, arrivedAt: AT } : s));
    const d = deps({ getStops: vi.fn(async () => withArrived) });
    await notifyTripWith(d, trip, [{ type: 'arrive_final', key: 'arrive_final', at: AT }]);
    d.sender.sent.length = 0;
    await notifyTripFinishedWith(d, trip, AT);
    expect(d.sender.sent).toHaveLength(0);
    expect(d.deletedTrips).toEqual(['trip-1']);
  });
});
