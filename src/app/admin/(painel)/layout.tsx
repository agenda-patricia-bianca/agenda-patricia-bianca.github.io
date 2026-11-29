import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/auth';
import { AdminNav } from '@/components/admin/admin-nav';

export const metadata: Metadata = { title: { default: 'Painel', template: '%s · Painel' }, robots: { index: false } };

export default async function PainelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdminPage();
  return (
    <div className="min-h-dvh bg-porcelain/40 lg:flex">
      <AdminNav role={admin.role} email={admin.email} />
      <main id="conteudo" className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
