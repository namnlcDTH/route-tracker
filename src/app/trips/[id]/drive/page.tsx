import { notFound, redirect } from 'next/navigation';
import { getOwner } from '@/lib/auth/get-owner';
import { getOwnedTrip, getStops } from '@/lib/db/trips';
import { compactSpeedRoute, toSpeedRoute } from '@/lib/speed/zones';
import { stopRouteIndices } from '@/lib/routing/stop-index';
import { getRouteContext, getViewerGeometry } from '@/lib/trips/route-cache';
import { DriverConsole, type DriverStop } from './DriverConsole';
import { SimConsole } from './SimConsole';

export const dynamic = 'force-dynamic';

export default async function DrivePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sim?: string }>;
}) {
  const { id } = await params;
  const { sim } = await searchParams;
  const owner = await getOwner();
  if (!owner) redirect('/login');
  const trip = await getOwnedTrip(owner.id, id);
  if (!trip) notFound();
  const [ctx, geometry, stopRows] = await Promise.all([getRouteContext(id), getViewerGeometry(id), getStops(id)]);
  const speedRoute = sim === '1' || trip.status !== 'finished' ? compactSpeedRoute(toSpeedRoute(ctx.route, stopRows.map((s) => s.name))) : null;
  if (sim === '1' && speedRoute) return (
      <SimConsole
        key={id}
        backHref={`/trips/${id}/drive`}
        realDriverHref={`/trips/${id}/drive`}
        title={trip.title}
        route={speedRoute}
      />
    );

  // Quãng đường từ đầu tuyến tới từng điểm dừng, để vẽ dải tiến độ.
  const idx = stopRouteIndices(ctx.route);
  const stops: DriverStop[] = stopRows.map((s) => ({
    seq: s.seq,
    name: s.name,
    lat: s.lat,
    lng: s.lng,
    dwellMin: s.planned_dwell_min,
    atM: ctx.cumDist[idx[s.seq] ?? 0] ?? 0,
  }));
  return (
    <DriverConsole
      key={id}
      tripId={id}
      title={trip.title}
      initialStatus={trip.status}
      speedRoute={speedRoute}
      geometry={geometry}
      stops={stops}
      totalDistanceM={ctx.route.totalDistanceM}
    />
  );
}
