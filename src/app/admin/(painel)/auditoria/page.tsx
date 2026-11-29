import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminPage } from '@/lib/auth';
import { describeAudit, entityLabel, type AuditRow } from '@/lib/audit';
import { formatDateTime } from '@/lib/format';
import { EmptyState, PageHeader } from '@/components/admin/page-header';

export const metadata: Metadata = { title: 'Histórico de alterações' };

const FILTERS = [
  ['', 'Tudo'], ['payments', 'Pagamentos'], ['appointments', 'Agendamentos'], ['clients', 'Clientes'],
  ['services', 'Serviços'], ['settings', 'Configurações'], ['schedule_blocks', 'Bloqueios'],
] as const;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ tipo?: string; pagina?: string }> }) {
  const { supabase } = await requireAdminPage({ owner: true });
  const { tipo = '', pagina } = await searchParams;
  const page = Math.max(1, Number(pagina) || 1);
  const size = 50;
  let q = supabase.from('audit_log').select('*').order('occurred_at', { ascending: false }).range((page - 1) * size, page * size - 1);
  if (FILTERS.some(([k]) => k === tipo) && tipo) q = q.eq('entity', tipo);
  const { data } = await q;
  const rows = ((data ?? []) as AuditRow[]).map((r) => ({ r, text: describeAudit(r) })).filter((x) => x.text);

  return (
    <div>
      <PageHeader title="Histórico de alterações" subtitle="Registro permanente — não pode ser editado nem apagado." />
      <div className="mb-5 flex flex-wrap gap-2">
        {FILTERS.map(([k, label]) => (
          <Link key={k} href={`/admin/auditoria${k ? `?tipo=${k}` : ''}`}
            className={`rounded-full border px-3 py-1.5 text-sm ${tipo === k ? 'border-ink bg-ink text-ivory' : 'border-line bg-white text-cocoa hover:bg-porcelain'}`}>{label}</Link>
        ))}
      </div>
      {rows.length === 0 ? <EmptyState>Nada registrado.</EmptyState> : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
          {rows.map(({ r, text }) => {
            const apptId = r.entity === 'appointments' ? r.entity_id : (r.details?.appointment_id as string | undefined) ?? (r.new_data?.appointment_id as string | undefined);
            return (
              <li key={r.id} className="flex flex-col gap-1 p-4 text-sm sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <span className="chip mr-2 bg-porcelain text-cocoa">{entityLabel(r.entity)}</span>
                  {apptId ? <Link href={`/admin/agendamentos/${apptId}`} className="hover:underline">{text}</Link> : text}
                </div>
                <p className="shrink-0 text-xs text-muted sm:text-right">{formatDateTime(r.occurred_at)}<br className="hidden sm:block" /> {r.actor_email ?? (r.actor_id ? 'painel' : 'cliente/site')}</p>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-5 flex justify-between text-sm">
        {page > 1 ? <Link href={`/admin/auditoria?${new URLSearchParams({ ...(tipo ? { tipo } : {}), pagina: String(page - 1) })}`} className="btn-ghost btn-sm">← Mais recentes</Link> : <span />}
        {(data ?? []).length === size && <Link href={`/admin/auditoria?${new URLSearchParams({ ...(tipo ? { tipo } : {}), pagina: String(page + 1) })}`} className="btn-ghost btn-sm">Mais antigos →</Link>}
      </div>
    </div>
  );
}
