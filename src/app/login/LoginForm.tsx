'use client';

import { useActionState } from 'react';
import { sendMagicLink, type LoginState } from './actions';

const initial: LoginState = { status: 'idle', message: '' };

export function LoginForm() {
  const [state, action, pending] = useActionState(sendMagicLink, initial);
  return (
    <form action={action} className="grid gap-4">
      <label className="block">
        <span className="label">Email</span>
        <input name="email" type="email" required autoComplete="email" placeholder="ban@vidu.com" className="input w-full" />
      </label>
      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? 'Đang gửi…' : 'Gửi link đăng nhập'}
      </button>
      {state.message && (
        <p role="status" className={`note ${state.status === 'error' ? 'is-bad' : 'is-ok'}`}>
          {state.message}
        </p>
      )}
      <p className="muted text-sm">Link trong email chỉ dùng được một lần.</p>
    </form>
  );
}
