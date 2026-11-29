import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight, Search, UserPlus } from 'lucide-react';
import { requireAdminPage } from '@/lib/auth';
import { formatBRL, formatDateShort, formatPhone } from '@/lib/format';
import { EmptyState, PageHeader } from '@/components/admin/page-header';

export const metadata: Metadata = { title: 'Clientes' };

type Row = {
  id: string; name: string; phone: string | null; appointments_count: number; completed_count: number;
  total_paid: string; total_pending: string; last_visit: string | null; next_visit: string | null; anonymized_at: string | null;
};

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string; filtro?: string }> }) {
  const { supabase, role } = await requireAdminPage();
  const { q = '', filtro } = await searchParams;
  const term = q.trim().slice(0, 60);
  const digits = term.replace(/\D/g, '');

  let query = supabase.from('client_summaries').select('*').is('anonymized_at', null).order('name').limit(200);
  if (digits.length >= 3) query = query.like('phone', `%${digits}%`);
  else if (term.length >= 2) query = query.ilike('name', `%${term.replace(/[%_\\]/g, '')}%`);
  if (filtro === 'pendentes') query = query.gt('total_pending', 0);
  const { data } = await query;
  const rows = (data ?? []) as Row[];
  const owner = role === 'owner';

  return (
    <div>
      <PageHeader title="Clientes" subtitle={`${rows.length} ${rows.length === 1 ? 'cliente' : 'clientes'}${term ? ` para “${term}”` : ''}`}
        actions={<Link href="/admin/clientes/nova" className="btn-primary btn-sm"><UserPlus className="size-4" /> Nova cliente</Link>} />

      <form className="mb-5 flex flex-col gap-2 sm:flex-row" role="search">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
          <input name="q" defaultValue={term} className="field pl-10" placeholder="Nome ou telefone" aria-label="Buscar cliente" />
        </div>
        {owner && (
          <select name="filtro" defaultValue={filtro ?? ''} className="field sm:w-56" aria-label="Filtro">
            <option value="">Todas</option>
            <option value="pendentes">Com valores pendentes</option>
          </select>
        )}
        <button className="btn-outline">Buscar</button>
      </form>

      {rows.length === 0 ? <EmptyState>Nenhuma cliente encontrada.</EmptyState> : (
        <ul className="space-y-2">
          {rows.map((c) => (
            <li key={c.id}>
              <Link href={`/admin/clientes/${c.id}`} className="group flex items-center gap-4 rounded-2xl border border-line bg-white p-4 transition hover:border-rose">
                <div className="grid size-11 shrink-0 place-items-center rounded-full bg-porcelain font-display text-lg">{c.name.charAt(0).toUpperCase()}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="text-sm text-cocoa">{formatPhone(c.phone)} · {c.appointments_count} {c.appointments_count === 1 ? 'agendamento' : 'agendamentos'}</p>
                  <p className="text-xs text-muted">
                    {c.next_visit ? `Próximo: ${formatDateShort(c.next_visit)}` : c.last_visit ? `Última visita: ${formatDateShort(c.last_visit)}` : 'Sem atendimentos concluídos'}
                  </p>
                </div>
                {owner && (
                  <div className="hidden text-right text-sm sm:block">
                    <p>{formatBRL(c.total_paid)} <span className="text-xs text-muted">pagos</span></p>
                    {Number(c.total_pending) > 0 && <p className="text-xs text-[#9a4a40]">{formatBRL(c.total_pending)} pendente</p>}
                  </div>
                )}
                <ChevronRight className="size-4 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
