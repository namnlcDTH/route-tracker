import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getProgress, getStops, getTripByToken } from '@/lib/db/trips';
import { getRouteContext, getViewerGeometry } from '@/lib/trips/route-cache';
import { buildViewerSnapshot } from '@/lib/viewer/snapshot';
import { ViewerClient } from './ViewerClient';

export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  return {
    title: 'Theo dõi chuyến đi',
    robots: { index: false, follow: false },
    manifest: `/t/${token}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: 'Theo dõi chuyến đi' },
  };
}

export default async function ViewerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const trip = await getTripByToken(token);
  if (!trip) notFound();
  const finished = trip.status === 'finished';
  const [stops, progress, ctx, geometry] = await Promise.all([
    getStops(trip.id),
    getProgress(trip.id),
    trip.status === 'active' ? getRouteContext(trip.id) : null,
    // Gửi bản đã đơn giản hoá (~15 m, giữ điểm dừng) thay vì toàn bộ geometry
    finished ? null : getViewerGeometry(trip.id),
  ]);
  return <ViewerClient token={token} geometry={geometry} initial={buildViewerSnapshot(trip, stops, progress, ctx)} />;
}
