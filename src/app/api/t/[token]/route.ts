import { getProgress, getStops, getTripByToken } from '@/lib/db/trips';
import { json, notFound } from '@/lib/http';
import { buildViewerSnapshot } from '@/lib/viewer/snapshot';

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const trip = await getTripByToken(token);
  if (!trip) return notFound();
  const [stops, progress] = await Promise.all([getStops(trip.id), getProgress(trip.id)]);
  const res = json(buildViewerSnapshot(trip, stops, progress));
  res.headers.set('X-Robots-Tag', 'noindex');
  return res;
}
