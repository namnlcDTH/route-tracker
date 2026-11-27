import Link from 'next/link';
import { TopBar } from '@/components/ui/TopBar';

export default function NotFound() {
  return (
    <div className="shell">
      <TopBar />
      <main className="grid min-h-[70dvh] content-center gap-5">
        <p className="kicker">Lỗi 404 · Hết đường</p>
        <h1 className="display text-[clamp(56px,10vw,112px)]">
          Đường cụt<span className="text-[var(--drv-amber)]">.</span>
        </h1>
        <hr className="lane max-w-md" />
        <p className="muted max-w-md">Trang hoặc link theo dõi này không tồn tại, hoặc đã được chủ chuyến thay bằng link mới.</p>
        <Link href="/" className="btn-secondary justify-self-start">
          Về trang chủ
        </Link>
      </main>
    </div>
  );
}
