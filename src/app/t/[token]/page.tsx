import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getProgress, getStops, getTripByToken } from '@/lib/db/trips';
import { buildViewerSnapshot } from '@/lib/viewer/snapshot';
import { ViewerClient } from './ViewerClient';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Theo dõi chuyến đi', robots: { index: false, follow: false } };

export default async function ViewerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const trip = await getTripByToken(token);
  if (!trip) notFound();
  const [stops, progress] = await Promise.all([getStops(trip.id), getProgress(trip.id)]);
  return (
    <ViewerClient
      token={token}
      geometry={trip.status === 'finished' ? null : trip.route.geometry}
      initial={buildViewerSnapshot(trip, stops, progress)}
    />
  );
}
