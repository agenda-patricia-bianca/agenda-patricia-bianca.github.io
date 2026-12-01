import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Check, CheckCheck, Hourglass, Phone, QrCode, RotateCcw, Send, UserX, XCircle } from 'lucide-react';
import { requireAdminPage } from '@/lib/auth';
import { env } from '@/lib/env';
import { uuid } from '@/lib/validation';
import {
  formatBRL, formatDateLongYear, formatDateShort, formatDateTime, formatDuration, formatPhone, formatTime,
  METHOD_LABEL, confirmedMessage, pendingRequestMessage, whatsappLink,
} from '@/lib/format';
import type { Appointment, Payment } from '@/lib/types';
import { describeAudit, type AuditRow } from '@/lib/audit';
import { pixCheckAction, rescheduleAction, setStatusAction, updateAppointmentAction, voidPaymentAction } from '@/app/admin/actions/appointments';
import { ActionForm, ConfirmSubmit, SubmitButton } from '@/components/admin/forms';
import { PaymentBadge, StatusBadge } from '@/components/admin/badges';
import { Section } from '@/components/admin/page-header';
import { SlotChooser } from '@/components/admin/slot-chooser';
import { PaymentForm } from '@/components/admin/payment-form';
import { WhatsAppIcon } from '@/components/site/brand-icons';
import { APPOINTMENT_SELECT } from '@/components/admin/appointment-row';

export const metadata: Metadata = { title: 'Agendamento' };

export default async function AppointmentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ criado?: string; whats?: string }> }) {
  const { supabase, role } = await requireAdminPage();
  const [{ id }, { criado, whats }] = await Promise.all([params, searchParams]);
  if (!uuid.safeParse(id).success) notFound();
  const owner = role === 'owner';

  const { data } = await supabase.from('appointments').select(APPOINTMENT_SELECT).eq('id', id).maybeSingle();
  if (!data) notFound();
  const a = data as unknown as Appointment;

  const [{ data: payments }, { data: audit }, { data: tokenRow }, { data: shop }] = await Promise.all([
    owner ? supabase.from('payments').select('*').eq('appointment_id', id).order('created_at') : Promise.resolve({ data: [] }),
    owner
      ? supabase.from('audit_log').select('*')
          .or(`and(entity.eq.appointments,entity_id.eq.${id}),details->>appointment_id.eq.${id}`)
          .order('occurred_at', { ascending: false }).limit(50)
      : Promise.resolve({ data: [] }),
    supabase.from('appointments').select('public_token').eq('id', id).maybeSingle(),
    supabase.from('settings').select('address_line,deposit_amount').eq('id', true).maybeSingle(),
  ]);
  const pays = (payments ?? []) as Payment[];
  const total = Number(a.total_price);
  const paid = Number(a.amount_paid);
  const remaining = Math.max(total - paid, 0);
  const clientName = a.clients?.name ?? a.booked_name;
  const firstName = clientName.split(' ')[0];
  const when = `${formatDateLongYear(a.starts_at)} às ${formatTime(a.starts_at)}`;
  // Mensagem de confirmação pronta para enviar à cliente pelo WhatsApp (1 toque).
  const token = (tokenRow as { public_token?: string } | null)?.public_token;
  const settings = shop as { address_line: string | null; deposit_amount: string | null } | null;
  const confirmMsg = confirmedMessage({
    firstName, serviceName: a.service_name, startsAt: a.starts_at, code: a.code,
    address: settings?.address_line,
    link: token ? `${env().SITE_URL.replace(/\/+$/, '')}/agendamento/${token}` : null,
  });
  const phoneE164 = a.clients?.phone ? `55${a.clients.phone}` : null;
  const waConfirm = whatsappLink(phoneE164, confirmMsg);
  const wa = a.status === 'confirmed'
    ? waConfirm
    : a.status === 'pending'
      ? whatsappLink(phoneE164, pendingRequestMessage({
          firstName, serviceName: a.service_name, startsAt: a.starts_at, code: a.code, deposit: settings?.deposit_amount,
        }))
      : whatsappLink(phoneE164, `Olá, ${firstName}!`);
  const active = a.status === 'pending' || a.status === 'confirmed';
  const statusForm = setStatusAction.bind(null, id);

  // Sinal pelo Pix (só a proprietária confere e registra pagamentos).
  const deposit = Number(a.deposit_due ?? 0);
  const showPix = owner && active && deposit > 0 && a.pix_check !== 'received';
  const pixForm = pixCheckAction.bind(null, id);
  const waPixMissing = whatsappLink(phoneE164,
    `Oi, ${firstName}! 💕
Ainda não localizei o Pix do sinal de ${formatBRL(deposit)} do seu horário (${a.code}).
Pode me mandar o comprovante por aqui, por favor? 🤍`);

  return (
    <div className="space-y-5">
      <Link href="/admin/agenda" className="inline-flex items-center gap-1 text-sm text-cocoa hover:text-ink"><ArrowLeft className="size-4" /> Agenda</Link>
      {criado && <p role="status" className="rounded-xl bg-[#e6efe6] px-4 py-3 text-sm text-[#3f6b44]">Agendamento criado.</p>}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-wider text-muted">{a.code}</p>
          <h1 className="display mt-1 text-2xl md:text-3xl">{clientName}</h1>
          <p className="mt-1 text-cocoa first-letter:uppercase">{a.service_name} · {when}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <StatusBadge status={a.status} long />
            {a.status !== 'cancelled' && <PaymentBadge status={a.payment_status} long />}
          </div>
        </div>
        <div className="flex gap-2">
          {a.clients?.phone && <a href={`tel:+55${a.clients.phone}`} className="btn-outline btn-sm"><Phone className="size-4" /> Ligar</a>}
          {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-outline btn-sm"><WhatsAppIcon className="size-4" /> WhatsApp</a>}
        </div>
      </div>

      {a.status === 'confirmed' && (
        <section className="flex flex-col gap-4 rounded-2xl border border-[#cfe0cf] bg-[#eef5ee] p-5 sm:flex-row sm:items-center sm:justify-between" aria-labelledby="avisar-cliente">
          <div>
            <h2 id="avisar-cliente" className="font-medium text-[#2f5a34]">
              {whats === 'ok' ? 'Cliente avisada automaticamente pelo WhatsApp' : 'Avisar a cliente'}
            </h2>
            <p className="mt-1 text-sm text-[#3f6b44]">
              {!waConfirm
                ? 'Esta cliente não tem telefone cadastrado.'
                : whats === 'ok'
                  ? 'A confirmação foi enviada com dia, horário, código e link. Se quiser, envie também uma mensagem sua.'
                  : whats === 'falhou'
                    ? 'Não foi possível enviar automaticamente. Use o botão: abre o WhatsApp com a mensagem pronta, é só tocar em Enviar.'
                    : 'Abre o WhatsApp com a mensagem de confirmação pronta (dia, horário, código e link). É só tocar em Enviar.'}
            </p>
          </div>
          {waConfirm && (
            <a href={waConfirm} target="_blank" rel="noopener noreferrer"
              className={whats === 'ok' ? 'btn-outline btn-sm shrink-0' : 'btn shrink-0 bg-[#2f6b3a] px-6 py-3.5 text-white hover:bg-[#25572e]'}>
              <Send className="size-4" /> {whats === 'ok' ? 'Enviar de novo' : 'Avisar cliente no WhatsApp'}
            </a>
          )}
        </section>
      )}

      {showPix && (
        <section id="pix" aria-labelledby="pix-title"
          className={`rounded-2xl border p-5 ${a.pix_reported_at && !a.pix_check ? 'border-[#ecd29c] bg-[#fdf6e7]' : 'border-line bg-white'}`}>
          <h2 id="pix-title" className="flex items-center gap-2 font-medium text-ink">
            <QrCode className="size-4 text-rose-deep" aria-hidden /> Pix do sinal · {formatBRL(deposit)}
          </h2>
          <p className="mt-1 text-sm text-cocoa">
            {a.pix_check === 'not_found'
              ? 'Você marcou que o Pix não caiu. O horário continua pendente e a cliente vê o aviso no link dela.'
              : a.pix_reported_at
                ? `A cliente avisou que fez o Pix em ${formatDateTime(a.pix_reported_at)}. Confira no app do banco se o valor caiu.`
                : 'A cliente ainda não avisou que fez o Pix.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <ActionForm action={pixForm} successMessage="Pix recebido."><input type="hidden" name="recebido" value="sim" />
              <SubmitButton className="btn btn-sm bg-[#2f6b3a] text-white hover:bg-[#25572e]"><Check className="size-4" /> Pix caiu{a.status === 'pending' ? ' · confirmar horário' : ''}</SubmitButton></ActionForm>
            {a.pix_reported_at && a.pix_check !== 'not_found' && (
              <ActionForm action={pixForm}><input type="hidden" name="recebido" value="nao" />
                <ConfirmSubmit className="btn-outline btn-sm"><Hourglass className="size-4" /> Não caiu</ConfirmSubmit></ActionForm>
            )}
            {a.pix_check === 'not_found' && waPixMissing && (
              <a href={waPixMissing} target="_blank" rel="noopener noreferrer" className="btn-outline btn-sm"><WhatsAppIcon className="size-4" /> Pedir comprovante</a>
            )}
          </div>
          <p className="mt-2 text-xs text-muted">“Pix caiu” registra {formatBRL(deposit)} em pagamentos (Pix){a.status === 'pending' ? ' e confirma o horário' : ''}.</p>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        <div className="space-y-5">
          {/* --- situação do atendimento --- */}
          <Section title="Situação do atendimento">
            <div className="flex flex-wrap gap-2">
              {a.status === 'pending' && (
                <ActionForm action={statusForm}><input type="hidden" name="status" value="confirmed" />
                  <SubmitButton className="btn-primary btn-sm"><Check className="size-4" /> Confirmar</SubmitButton></ActionForm>
              )}
              {active && (
                <ActionForm action={statusForm}><input type="hidden" name="status" value="completed" />
                  <SubmitButton className="btn-outline btn-sm"><CheckCheck className="size-4" /> Concluído</SubmitButton></ActionForm>
              )}
              {active && (
                <ActionForm action={statusForm}><input type="hidden" name="status" value="no_show" />
                  <ConfirmSubmit><UserX className="size-4" /> Não compareceu</ConfirmSubmit></ActionForm>
              )}
              {(a.status === 'cancelled' || a.status === 'no_show' || a.status === 'completed') && (
                <ActionForm action={statusForm}><input type="hidden" name="status" value="confirmed" />
                  <SubmitButton className="btn-outline btn-sm"><RotateCcw className="size-4" /> Reabrir como confirmado</SubmitButton></ActionForm>
              )}
            </div>
            {active && (
              <ActionForm action={statusForm} className="mt-5 border-t border-line pt-5">
                <input type="hidden" name="status" value="cancelled" />
                <label className="label" htmlFor="reason">Cancelar agendamento</label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input id="reason" name="reason" maxLength={300} className="field" placeholder="Motivo (opcional)" />
                  <ConfirmSubmit className="btn-outline btn-sm shrink-0"><XCircle className="size-4" /> Cancelar</ConfirmSubmit>
                </div>
                <p className="mt-1.5 text-xs text-muted">Cancelar libera o horário. Pagamentos já registrados continuam no histórico.</p>
              </ActionForm>
            )}
            {a.status === 'cancelled' && (
              <p className="mt-4 text-sm text-cocoa">Cancelado {a.cancelled_by === 'client' ? 'pela cliente' : 'no painel'}{a.cancel_reason ? `: “${a.cancel_reason}”` : '.'}</p>
            )}
          </Section>

          {/* --- financeiro --- */}
          {owner ? (
            <Section title="Financeiro">
              <div className="grid grid-cols-3 gap-2 text-center">
                <Money label="Total" value={total} />
                <Money label="Pago" value={paid} tone="good" />
                <Money label="Falta" value={remaining} tone={remaining > 0 ? 'warn' : undefined} />
              </div>
              {paid > total && <p className="mt-3 rounded-xl bg-[#fbf0dc] p-3 text-sm">Pago {formatBRL(paid - total)} acima do total (autorizado — veja o histórico).</p>}

              <div className="mt-6">
                <p className="label">Histórico de pagamentos</p>
                {pays.length === 0 ? <p className="text-sm text-muted">Nenhum pagamento registrado.</p> : (
                  <ul className="divide-y divide-line rounded-xl border border-line">
                    {pays.map((p) => (
                      <li key={p.id} className={`p-3.5 text-sm ${p.voided_at ? 'bg-porcelain/50' : ''}`}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className={`font-medium tabular-nums ${p.voided_at ? 'text-muted line-through' : ''}`}>{formatBRL(p.amount)}</span>
                          <span className="text-cocoa">{METHOD_LABEL[p.method]} · recebido em {formatDateShort(`${p.paid_on}T12:00:00Z`)}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted">Registrado em {formatDateTime(p.created_at)}{p.notes ? ` · ${p.notes}` : ''}</p>
                        {p.overpayment_authorized && <p className="mt-1 text-xs text-[#8a6420]">Acima do total — autorizado: {p.override_reason}</p>}
                        {p.voided_at ? (
                          <p className="mt-1 text-xs text-[#9a4a40]">Estornado em {formatDateTime(p.voided_at)}: {p.void_reason}</p>
                        ) : (
                          <details className="mt-2">
                            <summary className="cursor-pointer text-xs text-muted hover:text-ink">Estornar</summary>
                            <ActionForm action={voidPaymentAction.bind(null, id, p.id)} className="mt-2 flex flex-col gap-2 sm:flex-row">
                              <input name="reason" required minLength={5} maxLength={300} className="field py-2 text-sm" placeholder="Motivo do estorno" />
                              <ConfirmSubmit className="btn-outline btn-sm shrink-0">Estornar</ConfirmSubmit>
                            </ActionForm>
                          </details>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-6 border-t border-line pt-5">
                <p className="label mb-3">Registrar pagamento</p>
                <PaymentForm appointmentId={id} remaining={remaining} />
              </div>
            </Section>
          ) : (
            <Section title="Financeiro"><p className="text-sm text-cocoa">Valor: {formatBRL(total)}. O controle de pagamentos é exclusivo da proprietária.</p></Section>
          )}
        </div>

        <div className="space-y-5">
          <Section title="Detalhes">
            <dl className="space-y-2.5 text-sm">
              <Detail k="Cliente" v={<Link href={`/admin/clientes/${a.client_id}`} className="text-rose-deep hover:underline">{clientName}</Link>} />
              <Detail k="Telefone" v={formatPhone(a.clients?.phone) || '—'} />
              {a.booked_name !== clientName && <Detail k="Nome no agendamento" v={a.booked_name} />}
              <Detail k="Horário" v={`${formatTime(a.starts_at)} – ${formatTime(a.ends_at)} (${formatDuration(a.duration_minutes)})`} />
              <Detail k="Origem" v={a.source === 'online' ? 'Site' : 'Painel'} />
              <Detail k="Criado em" v={formatDateTime(a.created_at)} />
              {a.reschedule_count > 0 && <Detail k="Remarcações" v={String(a.reschedule_count)} />}
            </dl>
            {a.client_notes && <p className="mt-4 rounded-xl bg-porcelain/70 p-3 text-sm"><span className="block text-xs text-muted">Observação da cliente</span>{a.client_notes}</p>}
          </Section>

          {active && (
            <Section title="Remarcar">
              <ActionForm action={rescheduleAction.bind(null, id)} className="space-y-4" successMessage="Horário remarcado.">
                <SlotChooser serviceId={a.service_id} excludeId={id} />
                <SubmitButton className="btn-primary btn-sm">Salvar novo horário</SubmitButton>
              </ActionForm>
            </Section>
          )}

          <Section title={owner ? 'Valor e observações' : 'Observações internas'}>
            <ActionForm action={updateAppointmentAction.bind(null, id)} className="space-y-4">
              {owner && (
                <div>
                  <label className="label" htmlFor="total_price">Valor total</label>
                  <input id="total_price" name="total_price" inputMode="decimal" className="field max-w-[12rem]" defaultValue={total.toFixed(2).replace('.', ',')} />
                </div>
              )}
              <div>
                <label className="label" htmlFor="internal_notes">Observações internas</label>
                <textarea id="internal_notes" name="internal_notes" maxLength={2000} defaultValue={a.internal_notes ?? ''} className="field min-h-20" />
              </div>
              <SubmitButton className="btn-outline btn-sm">Salvar</SubmitButton>
            </ActionForm>
          </Section>

          {owner && (
            <Section title="Histórico de alterações">
              <ul className="space-y-3 text-sm">
                {((audit ?? []) as AuditRow[]).map((r) => ({ r, text: describeAudit(r) })).filter((x) => x.text).map(({ r, text }) => (
                  <li key={r.id} className="border-l-2 border-blush pl-3">
                    <p>{text}</p>
                    <p className="text-xs text-muted">{formatDateTime(r.occurred_at)} · {r.actor_email ?? (r.actor_id ? 'painel' : 'cliente/site')}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}

function Money({ label, value, tone }: { label: string; value: number; tone?: 'good' | 'warn' }) {
  return (
    <div className={`rounded-xl p-3 ${tone === 'warn' ? 'bg-[#f6e3e1]' : tone === 'good' ? 'bg-[#e6efe6]' : 'bg-porcelain/70'}`}>
      <p className="text-[0.68rem] tracking-[0.14em] text-muted uppercase">{label}</p>
      <p className="mt-1 font-display text-xl font-medium tabular-nums md:text-2xl">{formatBRL(value)}</p>
    </div>
  );
}

function Detail({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>;
}
