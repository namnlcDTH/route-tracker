import { getProgress, getStops, getTripByToken } from '@/lib/db/trips';
import { json, notFound } from '@/lib/http';
import { getRouteContext } from '@/lib/trips/route-cache';
import { buildViewerSnapshot } from '@/lib/viewer/snapshot';

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const trip = await getTripByToken(token);
  if (!trip) {
    const res = notFound();
    res.headers.set('X-Robots-Tag', 'noindex');
    return res;
  }
  const [stops, progress, ctx] = await Promise.all([
    getStops(trip.id),
    getProgress(trip.id),
    trip.status === 'active' ? getRouteContext(trip.id) : null,
  ]);
  const res = json(buildViewerSnapshot(trip, stops, progress, ctx));
  res.headers.set('X-Robots-Tag', 'noindex');
  return res;
}
