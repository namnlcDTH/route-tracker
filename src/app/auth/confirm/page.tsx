import { redirect } from 'next/navigation';
import { confirmLogin } from './actions';

const ALLOWED_TYPES = ['email', 'magiclink'];

/** GET chỉ hiển thị nút xác nhận; token chỉ bị tiêu thụ khi người dùng bấm (chống bộ quét link email). */
export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string }>;
}) {
  const { token_hash: tokenHash, type } = await searchParams;
  if (!tokenHash || !type || !ALLOWED_TYPES.includes(type)) redirect('/login?error=link');

  return (
    <main className="mx-auto max-w-sm space-y-4 p-6">
      <h1 className="text-xl font-semibold">Xác nhận đăng nhập</h1>
      <form action={confirmLogin} className="space-y-3">
        <input type="hidden" name="token_hash" value={tokenHash} />
        <input type="hidden" name="type" value={type} />
        <button type="submit" className="btn-primary w-full">
          Đăng nhập
        </button>
      </form>
    </main>
  );
}
