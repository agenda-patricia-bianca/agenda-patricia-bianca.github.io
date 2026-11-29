import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { isConfigured } from '@/lib/env';
import { getAdmin } from '@/lib/auth';
import { SetupNotice } from '@/components/site/setup-notice';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Entrar', robots: { index: false } };

export default async function LoginPage() {
  if (!isConfigured()) return <SetupNotice />;
  if (await getAdmin()) redirect('/admin');
  return (
    <main className="grid min-h-dvh place-items-center bg-gradient-to-b from-ivory to-porcelain px-5">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <p className="display text-2xl text-rose-deep">Patrícia Bianca</p>
          <p className="mt-2 text-[0.6rem] tracking-[0.42em] text-taupe uppercase">Painel administrativo</p>
        </div>
        <div className="card p-6">
          <LoginForm />
        </div>
        <p className="mt-6 text-center text-xs text-muted">Área restrita. Acessos são registrados.</p>
      </div>
    </main>
  );
}
