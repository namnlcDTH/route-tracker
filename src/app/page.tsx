import Link from 'next/link';
import { redirect } from 'next/navigation';
import { signOut } from '@/app/login/actions';
import { getOwner } from '@/lib/auth/get-owner';
import { listTrips } from '@/lib/db/trips';
import { DATE_FMT, STATUS_LABELS } from '@/lib/labels';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const owner = await getOwner();
  if (!owner) redirect('/login');
  const trips = await listTrips(owner.id);

  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Chuyến đi</h1>
        <Link href="/trips/new" className="btn-primary">
          Tạo chuyến
        </Link>
      </div>
      {trips.length === 0 ? (
        <p>Chưa có chuyến nào.</p>
      ) : (
        <ul className="divide-y">
          {trips.map((t) => (
            <li key={t.id} className="py-2">
              <Link href={`/trips/${t.id}`} className="font-medium text-blue-700">
                {t.title}
              </Link>
              <span className="ml-2 text-sm text-slate-500">
                {STATUS_LABELS[t.status]} · {DATE_FMT.format(new Date(t.created_at))}
              </span>
            </li>
          ))}
        </ul>
      )}
      <form action={signOut}>
        <button className="text-sm text-slate-500 underline">Đăng xuất</button>
      </form>
    </main>
  );
}
