import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getOwner } from '@/lib/auth/get-owner';
import { getOwnedTrip, getStops } from '@/lib/db/trips';
import { publicEnv } from '@/lib/env';
import { STATUS_LABELS } from '@/lib/labels';
import { durationText, kmText } from '@/lib/viewer/format';
import { ShareControls } from './ShareControls';

export const dynamic = 'force-dynamic';

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owner = await getOwner();
  if (!owner) redirect('/login');
  const trip = await getOwnedTrip(owner.id, id);
  if (!trip) notFound();
  const stops = await getStops(id);
  const shareUrl = `${publicEnv.appUrl}/t/${trip.share_token}`;

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-4">
      <Link href="/" className="text-sm text-blue-700">
        ← Danh sách chuyến
      </Link>
      <div>
        <h1 className="text-xl font-semibold">{trip.title}</h1>
        <p className="text-sm text-slate-500">
          {STATUS_LABELS[trip.status]} · {kmText(trip.total_distance_m)} · {durationText(trip.total_duration_s)} chạy xe
        </p>
      </div>
      <ShareControls tripId={id} shareUrl={shareUrl} />
      {trip.status !== 'finished' && (
        <Link href={`/trips/${id}/drive`} className="btn-primary inline-block">
          Mở trang tài xế
        </Link>
      )}
      <ol className="space-y-1">
        {stops.map((s) => (
          <li key={s.id}>
            {s.seq + 1}. {s.name}
            {s.planned_dwell_min > 0 && <span className="text-slate-500"> (nghỉ {s.planned_dwell_min} phút)</span>}
          </li>
        ))}
      </ol>
    </main>
  );
}
