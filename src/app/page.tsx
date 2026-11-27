import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { signOut } from '@/app/login/actions';
import { TopBar } from '@/components/ui/Brand';
import { RouteArt } from '@/components/ui/RouteArt';
import { StatusPill } from '@/components/ui/StatusPill';
import { getOwner } from '@/lib/auth/get-owner';
import { listTrips, type TripListItem } from '@/lib/db/trips';
import { DATE_FMT } from '@/lib/labels';
import { durationText, kmNum } from '@/lib/viewer/format';
import { Icon } from '@/components/ui/Icon';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Chuyến đi' };

const km = (m: number) => kmNum(m, m >= 100_000 ? 0 : 1);

function LogRow({ trip, index }: { trip: TripListItem; index: number }) {
  return (
    <li>
      <Link href={`/trips/${trip.id}`} className={`logrow is-${trip.status}`}>
        <span className="logrow-idx num" aria-hidden="true">
          {index + 1}
        </span>
        <span className="logrow-main">
          <span className="logrow-title">{trip.title}</span>
          <span className="logrow-meta">
            {DATE_FMT.format(new Date(trip.created_at))} · {durationText(trip.total_duration_s)} chạy xe
          </span>
        </span>
        <span className="logrow-km num">
          {km(trip.total_distance_m)}
          <small>km</small>
        </span>
        <span className="logrow-status">
          <StatusPill status={trip.status} />
        </span>
        <span className="logrow-arrow">
          <Icon name="arrow-right" />
        </span>
      </Link>
    </li>
  );
}

function Section({ title, trips, offset }: { title: string; trips: TripListItem[]; offset: number }) {
  if (trips.length === 0) return null;
  return (
    <section className="grid gap-3">
      <div className="flex items-center gap-4">
        <h2 className="kicker shrink-0">{title}</h2>
        <hr className="lane is-dim flex-1" />
        <span className="kicker num">{trips.length}</span>
      </div>
      <ul className="logbook">
        {trips.map((t, i) => (
          <LogRow key={t.id} trip={t} index={offset + i} />
        ))}
      </ul>
    </section>
  );
}

export default async function HomePage() {
  const owner = await getOwner();
  if (!owner) redirect('/login');
  const trips = await listTrips(owner.id);
  const active = trips.filter((t) => t.status === 'active');
  const planned = trips.filter((t) => t.status === 'planned');
  const finished = trips.filter((t) => t.status === 'finished');
  const doneKm = finished.reduce((sum, t) => sum + t.total_distance_m, 0);

  return (
    <div className="shell">
      <TopBar>
        <form action={signOut}>
          <button className="toplink">Đăng xuất</button>
        </form>
      </TopBar>

      <main className="grid gap-10">
        <header className="home-hero rise">
          <div className="grid gap-3">
            <p className="kicker">Sổ hành trình</p>
            <h1 className="display home-title">Chuyến đi</h1>
            <p className="muted">
              {trips.length} chuyến · {km(doneKm)} km đã hoàn thành
            </p>
          </div>
          <Link href="/trips/new" className={`${active.length ? 'btn-secondary' : 'btn-primary'} home-cta`}>
            <Icon name="plus" size={20} /> Tạo chuyến
          </Link>
        </header>

        {active.map((t) => (
          <section key={t.id} className="live-card rise rise-2" aria-label={`Đang chạy: ${t.title}`}>
            <div className="grid gap-2">
              <StatusPill status="active" />
              <h2 className="display live-title">{t.title}</h2>
              <p className="muted">
                {km(t.total_distance_m)} km · {durationText(t.total_duration_s)} chạy xe
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/trips/${t.id}/drive`} className="btn-primary">
                Vào buồng lái
              </Link>
              <Link href={`/trips/${t.id}`} className="btn-secondary">
                Chi tiết
              </Link>
            </div>
          </section>
        ))}

        {trips.length === 0 ? (
          <section className="card empty rise rise-2">
            <RouteArt />
            <div className="grid gap-3">
              <h2 className="display text-4xl">Chưa có chuyến nào</h2>
              <p className="muted">Dán link lịch trình Google Maps, hệ thống sẽ đọc các điểm dừng và tính tuyến đường.</p>
              <Link href="/trips/new" className="btn-primary justify-self-start">
                Tạo chuyến đầu tiên
              </Link>
            </div>
          </section>
        ) : (
          <div className="grid gap-10 rise rise-3">
            <Section title="Sắp đi" trips={planned} offset={0} />
            <Section title="Đã xong" trips={finished} offset={planned.length} />
          </div>
        )}
      </main>
    </div>
  );
}
