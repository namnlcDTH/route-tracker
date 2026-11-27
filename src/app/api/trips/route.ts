import { getOwner } from '@/lib/auth/get-owner';
import { countTripsCreatedSince } from '@/lib/db/trips';
import { dailyTripLimit, isOverDailyLimit } from '@/lib/trips/quota';
import { errorJson, invalid, json, readJson, unauthorized } from '@/lib/http';
import { getRoutingProvider } from '@/lib/routing/provider';
import { RoutingError } from '@/lib/routing/types';
import { createTrip } from '@/lib/trips/create';
import { createTripBody } from '@/lib/validation';

export async function POST(req: Request) {
  const owner = await getOwner();
  if (!owner) return unauthorized();
  const body = createTripBody.safeParse(await readJson(req));
  if (!body.success) return invalid(body.error);

  // Ai cũng đăng ký được, mỗi chuyến tốn một lần gọi Mapbox: giới hạn số chuyến tạo mỗi 24 giờ.
  const limit = dailyTripLimit();
  if (limit > 0) {
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    if (isOverDailyLimit(await countTripsCreatedSince(owner.id, since), limit)) {
      return errorJson(429, `Bạn đã tạo ${limit} chuyến trong 24 giờ qua. Hãy thử lại sau.`);
    }
  }

  try {
    const id = await createTrip(owner.id, body.data, getRoutingProvider());
    return json({ id }, 201);
  } catch (e) {
    if (e instanceof RoutingError) {
      return errorJson(502, `Không tính được đường đi (${e.message}). Hãy thử lại.`);
    }
    throw e;
  }
}
