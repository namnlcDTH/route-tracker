import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { RouteRibbon } from '@/components/RouteRibbon';
import { TripMapLazy } from '@/components/TripMapLazy';
import { TopBar } from '@/components/ui/TopBar';
import { StatusPill } from '@/components/ui/StatusPill';
import { getOwner } from '@/lib/auth/get-owner';
import { getOwnedTrip, getProgress, getStops } from '@/lib/db/trips';
import { publicEnv } from '@/lib/env';
import { DATE_FMT } from '@/lib/labels';
import { stopRouteIndices } from '@/lib/routing/stop-index';
import { getRouteContext, getViewerGeometry } from '@/lib/trips/route-cache';
import { durationText, hhmm, kmText } from '@/lib/viewer/format';
import { ShareControls } from './ShareControls';
import { Icon } from '@/components/ui/Icon';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Chi tiết chuyến' };

const km = (m: number) => (m / 1000).toFixed(1);

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owner = await getOwner();
  if (!owner) redirect('/login');
  const trip = await getOwnedTrip(owner.id, id);
  if (!trip) notFound();
  const [stopRows, ctx, geometry, progress] = await Promise.all([
    getStops(id),
    getRouteContext(id),
    getViewerGeometry(id),
    trip.status === 'active' ? getProgress(id) : null,
  ]);
  const shareUrl = `${publicEnv.appUrl}/t/${trip.share_token}`;

  // Quãng đường từ đầu tuyến tới từng điểm dừng, để đặt cột mốc trên dải tuyến.
  const idx = stopRouteIndices(ctx.route);
  const stops = stopRows.map((s) => ({ ...s, atM: ctx.cumDist[idx[s.seq] ?? 0] ?? 0 }));
  const mapStops = stops.map((s) => ({ seq: s.seq, name: s.name, lat: s.lat, lng: s.lng }));
  const dwellMin = stops.reduce((sum, s) => sum + s.planned_dwell_min, 0);
  const finished = trip.status === 'finished';
  const doneM = finished ? trip.total_distance_m : (progress?.distance_done_m ?? null);
  const nextSeq = finished ? stops.length : (progress?.next_stop_seq ?? null);
  const car =
    progress && progress.lat !== null && progress.lng !== null
      ? { lat: progress.lat, lng: progress.lng, heading: progress.heading }
      : null;
  const elapsedS =
    trip.started_at && trip.finished_at ? (Date.parse(trip.finished_at) - Date.parse(trip.started_at)) / 1000 : null;

  return (
    <div className="shell">
      <TopBar>
        <Link href="/" className="toplink">
          <Icon name="arrow-left" size={16} /> Danh sách
        </Link>
      </TopBar>

      <main className="grid gap-8">
        <header className="rise grid gap-4 pt-2">
          <div className="flex flex-wrap items-center gap-3">
            <StatusPill status={trip.status} />
            <span className="kicker">Tạo ngày {DATE_FMT.format(new Date(trip.created_at))}</span>
          </div>
          <h1 className="display text-[clamp(40px,7vw,80px)]">{trip.title}</h1>
          <div className="stats is-4">
            <div>
              <span className="kicker">Quãng đường</span>
              <span className="stat-value">
                {km(trip.total_distance_m)}
                <small>km</small>
              </span>
            </div>
            <div>
              <span className="kicker">Thời gian chạy</span>
              <span className="stat-value">{durationText(trip.total_duration_s)}</span>
            </div>
            <div>
              <span className="kicker">Điểm dừng</span>
              <span className="stat-value">{stops.length}</span>
            </div>
            <div>
              <span className="kicker">Tổng nghỉ</span>
              <span className="stat-value">
                {dwellMin}
                <small>phút</small>
              </span>
            </div>
          </div>
        </header>

        <div className="detail">
          <div className="detail-main rise rise-2">
            <div className="mapframe detail-map">
              <TripMapLazy
                geometry={geometry}
                stops={mapStops}
                car={car}
                nextStopSeq={finished ? null : (progress?.next_stop_seq ?? undefined)}
                className="h-full w-full"
              />
            </div>
            <div className="card">
              <div className="card-title">
                <h2 className="kicker">Dải tuyến</h2>
                <span className="kicker num">
                  {doneM !== null && !finished ? `${kmText(doneM)} / ` : ''}
                  {kmText(trip.total_distance_m)}
                </span>
              </div>
              <RouteRibbon stops={stops} totalM={trip.total_distance_m} doneM={doneM} nextSeq={nextSeq} />
            </div>
          </div>

          <div className="detail-side rise rise-3">
            <section className="card grid gap-3" aria-label="Lái xe">
              {finished ? (
                <>
                  <h2 className="display text-3xl">Chuyến đã kết thúc</h2>
                  <p className="muted">
                    {trip.started_at && trip.finished_at
                      ? `Xuất phát ${hhmm(trip.started_at)}, kết thúc ${hhmm(trip.finished_at)}`
                      : 'Không có thời gian chạy thực tế.'}
                    {elapsedS !== null && ` · ${durationText(elapsedS)}`}
                  </p>
                </>
              ) : (
                <>
                  <h2 className="display text-3xl">{trip.status === 'active' ? 'Đang trên đường' : 'Sẵn sàng khởi hành'}</h2>
                  <p className="muted">
                    {trip.planned_start_at && trip.status === 'planned'
                      ? `Dự kiến xuất phát ${hhmm(trip.planned_start_at)}, ${DATE_FMT.format(new Date(trip.planned_start_at))}.`
                      : 'Mở trên điện thoại đặt trong xe để gửi vị trí cho người thân.'}
                  </p>
                  <Link href={`/trips/${id}/drive`} className="btn-primary w-full">
                    Mở trang tài xế
                  </Link>
                  <Link href={`/trips/${id}/drive?sim=1`} className="textlink justify-self-start text-sm">
                    Thử cảnh báo tốc độ (mô phỏng)
                  </Link>
                </>
              )}
            </section>

            <ShareControls tripId={id} shareUrl={shareUrl} />

            <section className="card" aria-labelledby="stops-title">
              <div className="card-title">
                <h2 id="stops-title" className="kicker">
                  Cột mốc
                </h2>
                <span className="kicker num">{stops.length} điểm</span>
              </div>
              <ol className="milestones">
                {stops.map((s, i) => {
                  const done = nextSeq !== null && s.seq < nextSeq;
                  const state = done ? 'is-done' : s.seq === nextSeq ? 'is-next' : i === 0 || i === stops.length - 1 ? 'is-end' : '';
                  return (
                    <li key={s.id} className={done ? 'is-done' : ''}>
                      <span className={`kmpost ${state}`}>{s.seq + 1}</span>
                      <div className="milestone-body">
                        <p className="milestone-name">{s.name}</p>
                        {s.planned_dwell_min > 0 && <p className="milestone-meta">Nghỉ {s.planned_dwell_min} phút</p>}
                      </div>
                      <span className="milestone-side num">{done && !finished ? 'Đã qua · ' : ''}km {km(s.atM)}</span>
                    </li>
                  );
                })}
              </ol>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
