import { getOwner } from '@/lib/auth/get-owner';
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
