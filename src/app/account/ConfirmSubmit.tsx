'use client';

import { useFormStatus } from 'react-dom';

/** Nút submit có hỏi xác nhận trước thao tác không hoàn tác được; khoá nút trong lúc gửi. */
export function ConfirmSubmit({
  confirmText,
  className,
  children,
  pendingText = 'Đang xử lý…',
}: {
  confirmText: string;
  className: string;
  children: React.ReactNode;
  pendingText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={className}
      onClick={(e) => {
        if (!window.confirm(confirmText)) e.preventDefault();
      }}
    >
      {pending ? pendingText : children}
    </button>
  );
}
