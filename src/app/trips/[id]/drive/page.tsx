import { notFound, redirect } from 'next/navigation';
import { getOwner } from '@/lib/auth/get-owner';
import { getOwnedTrip } from '@/lib/db/trips';
import { DriverConsole } from './DriverConsole';

export const dynamic = 'force-dynamic';

export default async function DrivePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owner = await getOwner();
  if (!owner) redirect('/login');
  const trip = await getOwnedTrip(owner.id, id);
  if (!trip) notFound();
  return <DriverConsole key={id} tripId={id} title={trip.title} initialStatus={trip.status} />;
}
