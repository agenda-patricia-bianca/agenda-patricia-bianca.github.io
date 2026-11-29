import type { Metadata } from 'next';
import { Trash2 } from 'lucide-react';
import { requireAdminPage } from '@/lib/auth';
import { formatDateTime, spDate, WEEKDAYS } from '@/lib/format';
import type { BusinessHour } from '@/lib/types';
import { addBlockAction, addHoursAction, deleteBlockAction, deleteHoursAction } from '@/app/admin/actions/catalog';
import { ActionForm, ConfirmSubmit, SubmitButton } from '@/components/admin/forms';
import { EmptyState, PageHeader, Section } from '@/components/admin/page-header';

export const metadata: Metadata = { title: 'Horários e bloqueios' };

export default async function HoursPage() {
  const { supabase, role } = await requireAdminPage();
  const owner = role === 'owner';
  const [{ data: hours }, { data: blocks }] = await Promise.all([
    supabase.from('business_hours').select('*').order('weekday').order('start_time'),
    supabase.from('schedule_blocks').select('*').gte('ends_at', new Date().toISOString()).order('starts_at').limit(100),
  ]);
  const byDay = new Map<number, BusinessHour[]>();
  ((hours ?? []) as BusinessHour[]).forEach((h) => byDay.set(h.weekday, [...(byDay.get(h.weekday) ?? []), h]));
  const today = spDate();

  return (
    <div>
      <PageHeader title="Horários e bloqueios" subtitle="O site só oferece horários dentro do expediente e fora dos bloqueios." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Expediente semanal">
          <ul className="divide-y divide-line">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <li key={d} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span className="w-32 text-sm font-medium">{WEEKDAYS[d]}</span>
                <div className="flex flex-1 flex-wrap justify-end gap-2">
                  {(byDay.get(d) ?? []).length === 0 && <span className="text-sm text-muted">Fechado</span>}
                  {(byDay.get(d) ?? []).map((h) => (
                    <span key={h.id} className="inline-flex items-center gap-1 rounded-full bg-porcelain py-1 pr-1 pl-3 text-sm tabular-nums">
                      {h.start_time.slice(0, 5)}–{h.end_time.slice(0, 5)}
                      {owner && (
                        <ActionForm action={deleteHoursAction.bind(null, h.id)}>
                          <ConfirmSubmit confirmText="Remover?" className="grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs text-muted hover:bg-white"><Trash2 className="size-3.5" aria-label="Remover" /></ConfirmSubmit>
                        </ActionForm>
                      )}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          {owner && (
            <ActionForm action={addHoursAction} className="mt-5 space-y-4 border-t border-line pt-5">
              <p className="label">Adicionar intervalo</p>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                  <label key={d} className="cursor-pointer">
                    <input type="checkbox" name="weekday" value={d} className="peer sr-only" />
                    <span className="inline-block rounded-full border border-line px-3 py-1.5 text-sm peer-checked:border-ink peer-checked:bg-ink peer-checked:text-ivory peer-focus-visible:ring-2 peer-focus-visible:ring-rose">{WEEKDAYS[d].slice(0, 3)}</span>
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div><label className="label" htmlFor="h-start">Início</label><input id="h-start" name="start_time" type="time" required className="field" /></div>
                <div><label className="label" htmlFor="h-end">Fim</label><input id="h-end" name="end_time" type="time" required className="field" /></div>
                <SubmitButton className="btn-primary">Adicionar</SubmitButton>
              </div>
              <p className="text-xs text-muted">Para pausa de almoço, cadastre dois intervalos no mesmo dia (ex.: 09:00–12:00 e 13:00–19:00). O último atendimento termina até o fim do intervalo.</p>
            </ActionForm>
          )}
        </Section>

        <div className="space-y-6">
          <Section title="Bloquear dias (férias, folga, curso)">
            <ActionForm action={addBlockAction} resetOnSuccess className="space-y-4">
              <input type="hidden" name="kind" value="days" />
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label" htmlFor="b-from">De</label><input id="b-from" name="from" type="date" min={today} required className="field" /></div>
                <div><label className="label" htmlFor="b-to">Até</label><input id="b-to" name="to" type="date" min={today} className="field" /></div>
              </div>
              <div><label className="label" htmlFor="b-reason">Motivo <span className="normal-case tracking-normal text-muted">(interno)</span></label><input id="b-reason" name="reason" maxLength={200} className="field" placeholder="Ex.: férias" /></div>
              <SubmitButton className="btn-primary btn-sm">Bloquear dias</SubmitButton>
            </ActionForm>
          </Section>

          <Section title="Bloquear horário em um dia">
            <ActionForm action={addBlockAction} resetOnSuccess className="space-y-4">
              <input type="hidden" name="kind" value="hours" />
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-3 sm:col-span-1"><label className="label" htmlFor="bh-date">Dia</label><input id="bh-date" name="date" type="date" min={today} required className="field" /></div>
                <div><label className="label" htmlFor="bh-s">De</label><input id="bh-s" name="start_time" type="time" required className="field" /></div>
                <div><label className="label" htmlFor="bh-e">Até</label><input id="bh-e" name="end_time" type="time" required className="field" /></div>
              </div>
              <div><label className="label" htmlFor="bh-reason">Motivo <span className="normal-case tracking-normal text-muted">(interno)</span></label><input id="bh-reason" name="reason" maxLength={200} className="field" /></div>
              <SubmitButton className="btn-primary btn-sm">Bloquear horário</SubmitButton>
            </ActionForm>
          </Section>

          <Section title="Bloqueios ativos">
            {(blocks ?? []).length === 0 ? <EmptyState>Nenhum bloqueio futuro.</EmptyState> : (
              <ul className="divide-y divide-line">
                {(blocks ?? []).map((b: { id: string; starts_at: string; ends_at: string; reason: string | null }) => (
                  <li key={b.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <div>
                      <p className="tabular-nums">{formatDateTime(b.starts_at)} → {formatDateTime(b.ends_at)}</p>
                      {b.reason && <p className="text-xs text-muted">{b.reason}</p>}
                    </div>
                    <ActionForm action={deleteBlockAction.bind(null, b.id)}><ConfirmSubmit confirmText="Remover?" className="btn-ghost btn-sm">Remover</ConfirmSubmit></ActionForm>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
