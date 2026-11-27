import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { TopBar } from '@/components/ui/TopBar';
import { getOwner } from '@/lib/auth/get-owner';
import { NewTripForm } from './NewTripForm';
import { Icon } from '@/components/ui/Icon';

export const metadata: Metadata = { title: 'Tạo chuyến' };

export default async function NewTripPage() {
  if (!(await getOwner())) redirect('/login');
  return (
    <div className="shell">
      <TopBar>
        <Link href="/" className="toplink">
          <Icon name="arrow-left" size={16} /> Danh sách
        </Link>
      </TopBar>
      <main className="grid gap-8">
        <header className="rise grid gap-3 pt-3">
          <p className="kicker">Chuyến mới</p>
          <h1 className="display text-[clamp(48px,9vw,96px)]">Lên lộ trình</h1>
        </header>
        <NewTripForm />
      </main>
    </div>
  );
}
