import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CalendarPlus } from 'lucide-react';
import { requireAdminPage } from '@/lib/auth';
import { uuid } from '@/lib/validation';
import { formatBRL, formatDateShort, formatPhone, whatsappLink } from '@/lib/format';
import type { Appointment } from '@/lib/types';
import { anonymizeClientAction, updateClientAction } from '@/app/admin/actions/catalog';
import { ActionForm, ConfirmSubmit, SubmitButton } from '@/components/admin/forms';
import { EmptyState, Section } from '@/components/admin/page-header';
import { AppointmentRow, APPOINTMENT_SELECT } from '@/components/admin/appointment-row';
import { PhoneInput } from '@/components/admin/phone-input';
import { WhatsAppIcon } from '@/components/site/brand-icons';

export const metadata: Metadata = { title: 'Cliente' };

type Summary = { id: string; name: string; phone: string | null; internal_notes: string | null; created_at: string; anonymized_at: string | null;
  appointments_count: number; completed_count: number; total_paid: string; total_pending: string; last_visit: string | null };

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase, role } = await requireAdminPage();
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const [{ data: c }, { data: appts }] = await Promise.all([
    supabase.from('client_summaries').select('*').eq('id', id).maybeSingle(),
    supabase.from('appointments').select(APPOINTMENT_SELECT).eq('client_id', id).order('starts_at', { ascending: false }).limit(100),
  ]);
  if (!c) notFound();
  const client = c as Summary;
  const list = (appts ?? []) as unknown as Appointment[];
  const owner = role === 'owner';
  const procedures = new Map<string, number>();
  list.filter((a) => a.status === 'completed').forEach((a) => procedures.set(a.service_name, (procedures.get(a.service_name) ?? 0) + 1));
  const wa = whatsappLink(client.phone ? `55${client.phone}` : null, `Olá, ${client.name.split(' ')[0]}!`);

  return (
    <div className="space-y-5">
      <Link href="/admin/clientes" className="inline-flex items-center gap-1 text-sm text-cocoa hover:text-ink"><ArrowLeft className="size-4" /> Clientes</Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="display text-2xl md:text-3xl">{client.name}</h1>
          <p className="mt-1 text-cocoa">{formatPhone(client.phone) || 'Sem telefone'} · cliente desde {formatDateShort(client.created_at)}</p>
        </div>
        {!client.anonymized_at && (
          <div className="flex gap-2">
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-outline btn-sm"><WhatsAppIcon className="size-4" /> WhatsApp</a>}
            <Link href={`/admin/agendamentos/novo?cliente=${client.id}`} className="btn-primary btn-sm"><CalendarPlus className="size-4" /> Agendar</Link>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Agendamentos" value={String(client.appointments_count)} />
        <Stat label="Concluídos" value={String(client.completed_count)} />
        {owner && <Stat label="Valores pagos" value={formatBRL(client.total_paid)} />}
        {owner && <Stat label="Pendente" value={formatBRL(client.total_pending)} warn={Number(client.total_pending) > 0} />}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Section title="Histórico de agendamentos">
          {list.length === 0 ? <EmptyState>Nenhum agendamento.</EmptyState>
            : <div className="space-y-2">{list.map((a) => <AppointmentRow key={a.id} a={a} showDate showMoney={owner} />)}</div>}
        </Section>

        <div className="space-y-5">
          {procedures.size > 0 && (
            <Section title="Procedimentos realizados">
              <ul className="space-y-1.5 text-sm">
                {[...procedures].sort((a, b) => b[1] - a[1]).map(([name, n]) => (
                  <li key={name} className="flex justify-between"><span>{name}</span><span className="text-muted">{n}×</span></li>
                ))}
              </ul>
            </Section>
          )}
          {!client.anonymized_at && (
            <Section title="Dados da cliente">
              <ActionForm action={updateClientAction.bind(null, client.id)} className="space-y-4">
                <div><label className="label" htmlFor="name">Nome</label><input id="name" name="name" defaultValue={client.name} required minLength={2} maxLength={80} className="field" /></div>
                <div><label className="label" htmlFor="phone">Telefone</label><PhoneInput id="phone" name="phone" defaultValue={client.phone} required /></div>
                <div><label className="label" htmlFor="internal_notes">Observações internas</label><textarea id="internal_notes" name="internal_notes" defaultValue={client.internal_notes ?? ''} maxLength={2000} className="field min-h-24" /></div>
                <SubmitButton className="btn-outline btn-sm">Salvar</SubmitButton>
              </ActionForm>
            </Section>
          )}
          {owner && !client.anonymized_at && (
            <Section title="LGPD">
              <p className="text-sm text-cocoa">A pedido da cliente, remova nome, telefone e observações. Os registros financeiros continuam, sem identificação.</p>
              <ActionForm action={anonymizeClientAction.bind(null, client.id)} className="mt-3">
                <ConfirmSubmit confirmText="Confirmar remoção dos dados">Anonimizar cliente</ConfirmSubmit>
              </ActionForm>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <p className="text-[0.68rem] tracking-[0.14em] text-muted uppercase">{label}</p>
      <p className={`mt-1.5 font-display text-2xl font-medium tabular-nums ${warn ? 'text-[#9a4a40]' : ''}`}>{value}</p>
    </div>
  );
}
