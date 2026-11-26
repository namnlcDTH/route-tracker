import {
  countSubscriptions,
  deleteSubscription,
  hasSubscription,
  MAX_SUBSCRIPTIONS_PER_TRIP,
  upsertSubscription,
} from '@/lib/db/push';
import { getTripByToken } from '@/lib/db/trips';
import { errorJson, invalid, json, notFound, readJson } from '@/lib/http';
import { isAllowedPushEndpoint } from '@/lib/push/endpoint';
import { subscribeBody, unsubscribeBody } from '@/lib/push/validation';

type Ctx = { params: Promise<{ token: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const { token } = await params;
  const trip = await getTripByToken(token);
  if (!trip) return notFound();
  if (trip.status === 'finished') return errorJson(409, 'Chuyến đã kết thúc.');

  const body = subscribeBody.safeParse(await readJson(req));
  if (!body.success) return invalid(body.error);
  const { endpoint, keys } = body.data;
  if (!isAllowedPushEndpoint(endpoint)) return errorJson(400, 'Địa chỉ nhận thông báo không hợp lệ.');

  if (!(await hasSubscription(trip.id, endpoint)) && (await countSubscriptions(trip.id)) >= MAX_SUBSCRIPTIONS_PER_TRIP) {
    return errorJson(429, 'Chuyến này đã có quá nhiều người đăng ký nhận thông báo.');
  }
  await upsertSubscription(trip.id, { endpoint, p256dh: keys.p256dh, auth: keys.auth });
  return json({ ok: true }, 201);
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { token } = await params;
  const trip = await getTripByToken(token);
  if (!trip) return notFound();
  const body = unsubscribeBody.safeParse(await readJson(req));
  if (!body.success) return invalid(body.error);
  await deleteSubscription(trip.id, body.data.endpoint);
  return new Response(null, { status: 204 });
}
