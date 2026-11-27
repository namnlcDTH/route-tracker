import 'server-only';
import Link from 'next/link';
import { getOwner } from '@/lib/auth/get-owner';
import { BrandMark } from './Brand';
import { UserMenu } from './UserMenu';

/** Thanh đầu trang: logo bên trái; bên phải là các link của trang và người đang đăng nhập (nếu có). */
export async function TopBar({ children }: { children?: React.ReactNode }) {
  const owner = await getOwner();
  return (
    <header className="topbar">
      <Link href="/" className="brand" aria-label="Route Tracker — trang chủ">
        <BrandMark />
        <span className="brand-word">
          Route<b>/</b>Tracker
        </span>
      </Link>
      {(children || owner) && (
        <nav className="flex items-center gap-3">
          {children}
          {owner && <UserMenu user={{ email: owner.email, name: owner.name, avatarUrl: owner.avatarUrl }} />}
        </nav>
      )}
    </header>
  );
}
