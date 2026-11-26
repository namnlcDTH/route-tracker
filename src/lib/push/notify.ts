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
  route: { totalDurationS: number };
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

/** Gửi từng sự kiện một lần duy nhất (nhờ nhật ký) cho mọi đăng ký của chuyến. Không bao giờ ném lỗi. */
export async function notifyTripWith(d: NotifyDeps, trip: NotifyTrip, events: TripEvent[]): Promise<void> {
  if (events.length === 0) return;
  const sender = d.sender;
  if (!sender) {
    console.warn('[push] Chưa cấu hình VAPID, bỏ qua thông báo');
    return;
  }
  try {
    let names: string[] | null = null;
    for (const e of events) {
      if (!(await d.claimEvent(trip.id, e.key))) continue;
      const subs = await d.listSubscriptions(trip.id);
      if (subs.length === 0) continue;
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
    }
  } catch (err) {
    console.error('[push] Gửi thông báo thất bại', err);
  }
}

export async function notifyTripStartedWith(d: NotifyDeps, trip: NotifyTrip, startedAt: string): Promise<void> {
  try {
    const stops = await d.getStops(trip.id);
    const eta = stops.length >= 2 ? plannedFinalEta(startedAt, trip.route.totalDurationS, stops) : null;
    await notifyTripWith(d, trip, [{ type: 'start', key: 'start', at: startedAt, etaFinalAt: eta }]);
  } catch (err) {
    console.error('[push] Thông báo khởi hành thất bại', err);
  }
}

/** Gửi "kết thúc" nếu chưa báo "đến nơi", sau đó xoá mọi đăng ký của chuyến. */
export async function notifyTripFinishedWith(d: NotifyDeps, trip: NotifyTrip, finishedAt: string): Promise<void> {
  try {
    if (!(await d.hasEvent(trip.id, 'arrive_final'))) {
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
