import { notFound, redirect } from 'next/navigation';
import { getOwner } from '@/lib/auth/get-owner';
import { getOwnedTrip } from '@/lib/db/trips';
import { toSpeedRoute } from '@/lib/speed/zones';
import { DriverConsole } from './DriverConsole';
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
  const speedRoute = toSpeedRoute(trip.route);
  if (sim === '1') return <SimConsole key={id} tripId={id} title={trip.title} route={speedRoute} />;
  return (
    <DriverConsole key={id} tripId={id} title={trip.title} initialStatus={trip.status} speedRoute={speedRoute} />
  );
}
