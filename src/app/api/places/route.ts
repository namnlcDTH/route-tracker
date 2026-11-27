import { getOwner } from '@/lib/auth/get-owner';
import { errorJson, invalid, json, unauthorized } from '@/lib/http';
import { getPlacesProvider } from '@/lib/places/provider';
import { PlacesError } from '@/lib/places/types';
import { placesQuery } from '@/lib/validation';

/** GET /api/places?q=…&lat=…&lng=… — tìm địa điểm theo tên (chỉ chủ tài khoản). */
export async function GET(req: Request) {
  const owner = await getOwner();
  if (!owner) return unauthorized();
  const sp = new URL(req.url).searchParams;
  const parsed = placesQuery.safeParse({
    q: sp.get('q') ?? '',
    lat: sp.get('lat') ?? undefined,
    lng: sp.get('lng') ?? undefined,
  });
  if (!parsed.success) return invalid(parsed.error);
  const { q, lat, lng } = parsed.data;
  const near = lat !== undefined && lng !== undefined ? { lat, lng } : undefined;
  try {
    return json({ places: await getPlacesProvider().search(q, near) });
  } catch (e) {
    if (e instanceof PlacesError) return errorJson(502, e.message);
    throw e;
  }
}
