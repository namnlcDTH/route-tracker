import { deleteTripSubscriptions } from '@/lib/db/push';
import { guardOwnedTrip } from '@/lib/auth/trip-guard';
import { setShareToken } from '@/lib/db/trips';
import { json } from '@/lib/http';
import { newShareToken } from '@/lib/share-token';

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await guardOwnedTrip(id);
  if (!g.ok) return g.response;
  const shareToken = newShareToken();
  await setShareToken(id, shareToken);
  // Link cũ bị thu hồi → người có link cũ không nhận thông báo nữa.
  await deleteTripSubscriptions(id);
  return json({ shareToken });
}
