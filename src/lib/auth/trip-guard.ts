import 'server-only';
import type { TripRow } from '@/lib/db/mappers';
import { getOwnedTrip } from '@/lib/db/trips';
import { notFound, unauthorized } from '@/lib/http';
import { getOwner, type Owner } from './get-owner';

export type Guarded = { ok: true; owner: Owner; trip: TripRow } | { ok: false; response: Response };

export async function guardOwnedTrip(tripId: string): Promise<Guarded> {
  const owner = await getOwner();
  if (!owner) return { ok: false, response: unauthorized() };
  const trip = await getOwnedTrip(owner.id, tripId);
  if (!trip) return { ok: false, response: notFound() };
  return { ok: true, owner, trip };
}
