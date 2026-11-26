'use client';

import { useFormStatus } from 'react-dom';

/** Khoá nút khi đang gửi: bấm nhiều lần sẽ gửi lại token đã dùng và bị báo "link hết hạn". */
export function ConfirmButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary w-full" disabled={pending} aria-disabled={pending}>
      {pending ? 'Đang đăng nhập…' : 'Đăng nhập'}
    </button>
  );
}
