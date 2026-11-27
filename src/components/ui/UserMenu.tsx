'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { signOut } from '@/app/login/actions';
import { Avatar } from './Avatar';
import { Icon } from './Icon';

export interface MenuUser {
  email: string;
  name: string | null;
  avatarUrl: string | null;
}

/** Góc phải thanh đầu trang: ai đang đăng nhập, mở menu tài khoản / đăng xuất. */
export function UserMenu({ user }: { user: MenuUser }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const display = user.name ?? user.email;
  return (
    <div className="usermenu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="usermenu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Tài khoản: ${display}`}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="usermenu-id">
          <span className="usermenu-name">{display}</span>
          {user.name && <span className="usermenu-email">{user.email}</span>}
        </span>
        <Avatar name={user.name} email={user.email} url={user.avatarUrl} />
      </button>

      {open && (
        <div id={menuId} role="menu" className="usermenu-panel">
          <div className="usermenu-head">
            <Avatar name={user.name} email={user.email} url={user.avatarUrl} size={44} />
            <div className="min-w-0">
              <p className="usermenu-panel-name">{display}</p>
              {user.name && <p className="usermenu-panel-email">{user.email}</p>}
            </div>
          </div>
          <Link href="/account" role="menuitem" className="usermenu-item" onClick={() => setOpen(false)}>
            <Icon name="shield" /> Tài khoản &amp; phiên đăng nhập
          </Link>
          <form action={signOut}>
            <button type="submit" role="menuitem" className="usermenu-item">
              <Icon name="log-out" /> Đăng xuất
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
