'use client';

import { useActionState } from 'react';
import { sendMagicLink, type LoginState } from './actions';

const initial: LoginState = { status: 'idle', message: '' };

export function LoginForm() {
  const [state, action, pending] = useActionState(sendMagicLink, initial);
  return (
    <form action={action} className="space-y-3">
      <label className="block">
        <span className="label">Email</span>
        <input name="email" type="email" required autoComplete="email" className="input w-full" />
      </label>
      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? 'Đang gửi…' : 'Gửi link đăng nhập'}
      </button>
      {state.message && (
        <p className={state.status === 'error' ? 'text-red-700' : 'text-green-700'}>{state.message}</p>
      )}
    </form>
  );
}
