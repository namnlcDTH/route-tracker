import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { TopBar } from '@/components/ui/Brand';
import { confirmLogin } from './actions';
import { ConfirmButton } from './ConfirmButton';

const ALLOWED_TYPES = ['email', 'magiclink'];

export const metadata: Metadata = { title: 'Xác nhận đăng nhập' };

/** GET chỉ hiển thị nút xác nhận; token chỉ bị tiêu thụ khi người dùng bấm (chống bộ quét link email). */
export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string }>;
}) {
  const { token_hash: tokenHash, type } = await searchParams;
  if (!tokenHash || !type || !ALLOWED_TYPES.includes(type)) redirect('/login?error=link');

  return (
    <div className="shell">
      <TopBar />
      <main className="grid min-h-[70dvh] place-items-center">
        <section className="card rise w-full max-w-md">
          <p className="kicker">Bước cuối</p>
          <h1 className="display mt-2 mb-3 text-4xl">Xác nhận đăng nhập</h1>
          <p className="muted mb-6">Bấm một lần để vào bảng điều khiển chuyến đi.</p>
          <form action={confirmLogin}>
            <input type="hidden" name="token_hash" value={tokenHash} />
            <input type="hidden" name="type" value={type} />
            <ConfirmButton />
          </form>
        </section>
      </main>
    </div>
  );
}
