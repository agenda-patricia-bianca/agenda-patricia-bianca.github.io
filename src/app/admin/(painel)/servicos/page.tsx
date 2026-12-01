import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { requireAdminPage } from '@/lib/auth';
import { formatBRL, formatDuration } from '@/lib/format';
import type { Service } from '@/lib/types';
import { deleteServiceAction, restoreServiceAction } from '@/app/admin/actions/catalog';
import { ActionForm, ConfirmSubmit, SubmitButton } from '@/components/admin/forms';
import { EmptyState, PageHeader, Section } from '@/components/admin/page-header';
import { ServiceForm } from '@/components/admin/service-form';

export const metadata: Metadata = { title: 'Serviços' };

export default async function ServicesPage() {
  const { supabase } = await requireAdminPage({ owner: true });
  const { data } = await supabase.from('services').select('*').order('display_order').order('name');
  const all = (data ?? []) as Service[];
  const current = all.filter((s) => !s.archived_at);
  const archived = all.filter((s) => s.archived_at);

  return (
    <div>
      <PageHeader title="Serviços" subtitle="Preços e durações aparecem para as clientes na hora de agendar." />
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-3">
          {current.length === 0 && <EmptyState>Nenhum serviço ainda. Cadastre o primeiro ao lado.</EmptyState>}
          {current.map((s) => (
            <div key={s.id} className="flex items-center gap-4 rounded-2xl border border-line bg-white p-4">
              <div className="relative size-14 shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-nude to-blush">
                {s.image_url ? <Image src={s.image_url} alt="" fill sizes="56px" className="object-cover" /> : <Sparkles className="absolute inset-0 m-auto size-5 text-white" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{s.name}</p>
                <p className="text-sm text-cocoa">{formatBRL(s.price)} · {formatDuration(s.duration_minutes)}{s.duration_label ? ` (no site: ${s.duration_label})` : ''}</p>
                {!s.is_active && (
                  <p className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="chip bg-porcelain text-muted">Oculto do site</span>
                    <span className="text-xs text-muted">Confira preço e duração antes de ativar.</span>
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center">
                <Link href={`/admin/servicos/${s.id}`} className="btn-outline btn-sm">Editar</Link>
                <ActionForm action={deleteServiceAction.bind(null, s.id)}><ConfirmSubmit confirmText="Confirmar exclusão" className="btn-ghost btn-sm">Excluir</ConfirmSubmit></ActionForm>
              </div>
            </div>
          ))}
          {archived.length > 0 && (
            <details className="mt-6">
              <summary className="cursor-pointer text-sm text-cocoa">Arquivados ({archived.length})</summary>
              <div className="mt-3 space-y-2">
                {archived.map((s) => (
                  <div key={s.id} className="flex items-center justify-between rounded-2xl border border-dashed border-line bg-white/60 p-3 text-sm">
                    <span>{s.name}</span>
                    <ActionForm action={restoreServiceAction.bind(null, s.id)}><SubmitButton className="btn-ghost btn-sm">Restaurar</SubmitButton></ActionForm>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
        <Section title="Novo serviço" className="h-fit"><ServiceForm /></Section>
      </div>
    </div>
  );
}
