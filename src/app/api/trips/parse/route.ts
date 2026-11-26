import { getOwner } from '@/lib/auth/get-owner';
import { PARSE_ERROR_MESSAGES, resolveGoogleMapsLink } from '@/lib/gmaps-link';
import { errorJson, invalid, json, readJson, unauthorized } from '@/lib/http';
import { parseLinkBody } from '@/lib/validation';

export async function POST(req: Request) {
  const owner = await getOwner();
  if (!owner) return unauthorized();
  const body = parseLinkBody.safeParse(await readJson(req));
  if (!body.success) return invalid(body.error);

  const result = await resolveGoogleMapsLink(body.data.url);
  if (!result.ok) {
    const { code, stops } = result.error;
    const message = PARSE_ERROR_MESSAGES[code] + (stops?.length ? ` ${stops.join('; ')}` : '');
    return errorJson(400, message, { error: result.error });
  }
  return json({ stops: result.stops });
}
