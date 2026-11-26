import 'server-only';
import * as pushDb from '@/lib/db/push';
import type { SubscriptionRow } from '@/lib/db/push';
import { toStopState } from '@/lib/db/mappers';
import { getStops } from '@/lib/db/trips';
import { publicEnv } from '@/lib/env';
import type { StopState } from '@/lib/progress/types';
import { plannedFinalEta, type TripEvent } from './events';
import { buildMessage } from './message';
import { getPushSender, type PushSender } from './sender';

export interface NotifyTrip {
  id: string;
  title: string;
  share_token: string;
  total_duration_s: number;
}

export interface NotifyDeps {
  sender: PushSender | null;
  appUrl: string;
  claimEvent(tripId: string, key: string): Promise<boolean>;
  hasEvent(tripId: string, key: string): Promise<boolean>;
  listSubscriptions(tripId: string): Promise<SubscriptionRow[]>;
  deleteSubscriptionById(id: string): Promise<void>;
  deleteTripSubscriptions(tripId: string): Promise<void>;
  getStops(tripId: string): Promise<StopState[]>;
  stopNames(tripId: string): Promise<string[]>;
}

function defaultDeps(): NotifyDeps {
  return {
    sender: getPushSender(),
    appUrl: publicEnv.appUrl,
    claimEvent: pushDb.claimEvent,
    hasEvent: pushDb.hasEvent,
    listSubscriptions: pushDb.listSubscriptions,
    deleteSubscriptionById: pushDb.deleteSubscriptionById,
    deleteTripSubscriptions: pushDb.deleteTripSubscriptions,
    getStops: async (id) => (await getStops(id)).map(toStopState),
    stopNames: async (id) => (await getStops(id)).map((s) => s.name),
  };
}

/** Gửi từng sự kiện một lần duy nhất (nhờ nhật ký) cho mọi đăng ký của chuyến; best-effort, không thử lại. Không bao giờ ném lỗi. */
export async function notifyTripWith(d: NotifyDeps, trip: NotifyTrip, events: TripEvent[]): Promise<void> {
  if (events.length === 0) return;
  const sender = d.sender;
  if (!sender) {
    console.warn('[push] Chưa cấu hình VAPID, bỏ qua thông báo');
    return;
  }
  let names: string[] | null = null;
  for (const e of events) {
    try {
      // Không có người nhận thì không ghi nhật ký: lô/đăng ký sau vẫn còn có thể gửi sự kiện này.
      const subs = await d.listSubscriptions(trip.id);
      if (subs.length === 0) continue;
      if (!(await d.claimEvent(trip.id, e.key))) continue;
      names ??= await d.stopNames(trip.id);
      const msg = buildMessage(e, {
        tripId: trip.id,
        title: trip.title,
        stopNames: names,
        url: `${d.appUrl}/t/${trip.share_token}`,
      });
      const payload = JSON.stringify(msg);
      await Promise.allSettled(
        subs.map(async (s) => {
          if ((await sender.send(s, payload)) === 'gone') await d.deleteSubscriptionById(s.id);
        }),
      );
    } catch (err) {
      console.error(`[push] Gửi sự kiện ${e.key} thất bại`, err);
    }
  }
}

export async function notifyTripStartedWith(d: NotifyDeps, trip: NotifyTrip, startedAt: string): Promise<void> {
  try {
    const stops = await d.getStops(trip.id);
    const eta = stops.length >= 2 ? plannedFinalEta(startedAt, trip.total_duration_s, stops) : null;
    await notifyTripWith(d, trip, [{ type: 'start', key: 'start', at: startedAt, etaFinalAt: eta }]);
  } catch (err) {
    console.error('[push] Thông báo khởi hành thất bại', err);
  }
}

/** Gửi "đến nơi" (nếu điểm cuối đã có arrivedAt; nhật ký chặn trùng) hoặc "kết thúc", sau đó xoá mọi đăng ký. */
export async function notifyTripFinishedWith(d: NotifyDeps, trip: NotifyTrip, finishedAt: string): Promise<void> {
  try {
    // Quyết định theo trạng thái CSDL (không theo nhật ký) để không lệch với lô vị trí đang xử lý song song.
    const stops = await d.getStops(trip.id);
    const final = stops.length > 0 ? stops.reduce((m, s) => (s.seq > m.seq ? s : m)) : null;
    if (final?.arrivedAt) {
      await notifyTripWith(d, trip, [{ type: 'arrive_final', key: 'arrive_final', at: final.arrivedAt }]);
    } else {
      await notifyTripWith(d, trip, [{ type: 'finish', key: 'finish', at: finishedAt }]);
    }
    await d.deleteTripSubscriptions(trip.id);
  } catch (err) {
    console.error('[push] Thông báo kết thúc thất bại', err);
  }
}

export const notifyTrip = (trip: NotifyTrip, events: TripEvent[]) => notifyTripWith(defaultDeps(), trip, events);
export const notifyTripStarted = (trip: NotifyTrip, startedAt: string) =>
  notifyTripStartedWith(defaultDeps(), trip, startedAt);
export const notifyTripFinished = (trip: NotifyTrip, finishedAt: string) =>
  notifyTripFinishedWith(defaultDeps(), trip, finishedAt);
