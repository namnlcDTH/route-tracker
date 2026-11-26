import 'server-only';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import type { StoredSubscription } from '@/lib/push/sender';

export const MAX_SUBSCRIPTIONS_PER_TRIP = 50;

export interface SubscriptionRow extends StoredSubscription {
  id: string;
}

const db = () => createSupabaseAdmin();

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** Ghi nhật ký sự kiện; true nếu là lần đầu (được phép gửi). */
export async function claimEvent(tripId: string, key: string): Promise<boolean> {
  const { data, error } = await db()
    .from('trip_notifications')
    .upsert({ trip_id: tripId, event_key: key }, { onConflict: 'trip_id,event_key', ignoreDuplicates: true })
    .select('event_key');
  check(error);
  return (data?.length ?? 0) > 0;
}

export async function hasEvent(tripId: string, key: string): Promise<boolean> {
  const { count, error } = await db()
    .from('trip_notifications')
    .select('event_key', { count: 'exact', head: true })
    .eq('trip_id', tripId)
    .eq('event_key', key);
  check(error);
  return (count ?? 0) > 0;
}

export async function listSubscriptions(tripId: string): Promise<SubscriptionRow[]> {
  const { data, error } = await db().from('push_subscriptions').select('id,endpoint,p256dh,auth').eq('trip_id', tripId);
  check(error);
  return (data as SubscriptionRow[] | null) ?? [];
}

export async function countSubscriptions(tripId: string): Promise<number> {
  const { count, error } = await db()
    .from('push_subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('trip_id', tripId);
  check(error);
  return count ?? 0;
}

export async function hasSubscription(tripId: string, endpoint: string): Promise<boolean> {
  const { count, error } = await db()
    .from('push_subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('trip_id', tripId)
    .eq('endpoint', endpoint);
  check(error);
  return (count ?? 0) > 0;
}

export async function upsertSubscription(tripId: string, s: StoredSubscription): Promise<void> {
  const { error } = await db()
    .from('push_subscriptions')
    .upsert({ trip_id: tripId, endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }, { onConflict: 'trip_id,endpoint' });
  check(error);
}

export async function deleteSubscription(tripId: string, endpoint: string): Promise<void> {
  const { error } = await db().from('push_subscriptions').delete().eq('trip_id', tripId).eq('endpoint', endpoint);
  check(error);
}

export async function deleteSubscriptionById(id: string): Promise<void> {
  const { error } = await db().from('push_subscriptions').delete().eq('id', id);
  check(error);
}

export async function deleteTripSubscriptions(tripId: string): Promise<void> {
  const { error } = await db().from('push_subscriptions').delete().eq('trip_id', tripId);
  check(error);
}
