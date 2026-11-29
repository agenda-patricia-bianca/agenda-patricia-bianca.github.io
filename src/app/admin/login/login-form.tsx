'use client';
import { useActionState } from 'react';
import { Loader2, LockKeyhole } from 'lucide-react';
import { loginAction } from '@/app/admin/actions/auth';

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="email" className="label">E-mail</label>
        <input id="email" name="email" type="email" autoComplete="username" required className="field" />
      </div>
      <div>
        <label htmlFor="password" className="label">Senha</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required minLength={8} className="field" />
      </div>
      {state && !state.ok && <p role="alert" className="rounded-xl bg-blush/40 p-3 text-sm">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? <Loader2 className="size-4 animate-spin" /> : <LockKeyhole className="size-4" />} Entrar
      </button>
    </form>
  );
}
