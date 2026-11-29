import type { Metadata } from 'next';
import Link from 'next/link';
import { Ban, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { requireAdminPage } from '@/lib/auth';
import { addDays, formatPlainDate, formatTime, spDate, spToISO, weekdayOf, WEEKDAYS_SHORT } from '@/lib/format';
import type { Appointment } from '@/lib/types';
import { AppointmentRow, APPOINTMENT_SELECT } from '@/components/admin/appointment-row';
import { StatusBadge } from '@/components/admin/badges';
import { EmptyState } from '@/components/admin/page-header';

export const metadata: Metadata = { title: 'Agenda' };

type View = 'dia' | 'semana' | 'mes';
type Block = { id: string; starts_at: string; ends_at: string; reason: string | null };

function range(view: View, d: string) {
  if (view === 'dia') return { from: d, to: addDays(d, 1) };
  if (view === 'semana') {
    const start = addDays(d, -((weekdayOf(d) + 6) % 7)); // segunda
    return { from: start, to: addDays(start, 7) };
  }
  const first = `${d.slice(0, 7)}-01`;
  const gridStart = addDays(first, -((weekdayOf(first) + 6) % 7));
  return { from: gridStart, to: addDays(gridStart, 42), first };
}

export default async function AgendaPage({ searchParams }: { searchParams: Promise<{ v?: string; d?: string; cancelados?: string }> }) {
  const { supabase, role } = await requireAdminPage();
  const sp = await searchParams;
  const view: View = sp.v === 'semana' || sp.v === 'mes' ? sp.v : 'dia';
  const today = spDate();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(sp.d ?? '') ? sp.d! : today;
  const showCancelled = sp.cancelados === '1';
  const r = range(view, d);

  let q = supabase.from('appointments').select(APPOINTMENT_SELECT)
    .gte('starts_at', spToISO(r.from, '00:00')).lt('starts_at', spToISO(r.to, '00:00')).order('starts_at');
  if (!showCancelled) q = q.neq('status', 'cancelled');
  const [{ data: appts }, { data: blocks }] = await Promise.all([
    q,
    supabase.from('schedule_blocks').select('id,starts_at,ends_at,reason')
      .lt('starts_at', spToISO(r.to, '00:00')).gt('ends_at', spToISO(r.from, '00:00')).order('starts_at'),
  ]);
  const list = (appts ?? []) as unknown as Appointment[];
  const blockList = (blocks ?? []) as Block[];
  const byDay = new Map<string, Appointment[]>();
  list.forEach((a) => {
    const k = spDate(a.starts_at);
    byDay.set(k, [...(byDay.get(k) ?? []), a]);
  });
  const blocksOn = (day: string) => blockList.filter((b) => b.starts_at < spToISO(addDays(day, 1), '00:00') && b.ends_at > spToISO(day, '00:00'));

  const step = view === 'dia' ? 1 : view === 'semana' ? 7 : 0;
  const prev = view === 'mes' ? shiftMonth(d, -1) : addDays(d, -step);
  const next = view === 'mes' ? shiftMonth(d, 1) : addDays(d, step);
  const href = (p: Partial<{ v: View; d: string; cancelados: string }>) => {
    const u = new URLSearchParams({ v: p.v ?? view, d: p.d ?? d });
    if ((p.cancelados ?? (showCancelled ? '1' : '')) === '1') u.set('cancelados', '1');
    return `/admin/agenda?${u}`;
  };
  const title = view === 'dia' ? formatPlainDate(d, { weekday: 'long', day: 'numeric', month: 'long' })
    : view === 'semana' ? `${formatPlainDate(r.from, { day: 'numeric', month: 'short' })} – ${formatPlainDate(addDays(r.to, -1), { day: 'numeric', month: 'short' })}`
    : formatPlainDate(`${d.slice(0, 7)}-15`, { month: 'long', year: 'numeric' });

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-full border border-line bg-white p-1 text-sm">
          {(['dia', 'semana', 'mes'] as View[]).map((v) => (
            <Link key={v} href={href({ v })} className={`rounded-full px-4 py-1.5 ${view === v ? 'bg-ink text-ivory' : 'text-cocoa hover:bg-porcelain'}`}>
              {v === 'dia' ? 'Dia' : v === 'semana' ? 'Semana' : 'Mês'}
            </Link>
          ))}
        </div>
        <Link href="/admin/agendamentos/novo" className="btn-primary btn-sm"><Plus className="size-4" /> Novo</Link>
      </div>

      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Link href={href({ d: prev })} className="grid size-9 place-items-center rounded-full border border-line bg-white hover:bg-porcelain" aria-label="Anterior"><ChevronLeft className="size-4" /></Link>
          <Link href={href({ d: next })} className="grid size-9 place-items-center rounded-full border border-line bg-white hover:bg-porcelain" aria-label="Próximo"><ChevronRight className="size-4" /></Link>
          <Link href={href({ d: today })} className="ml-1 rounded-full px-3 py-1.5 text-sm text-cocoa hover:bg-porcelain">Hoje</Link>
        </div>
        <h1 className="display text-right text-lg first-letter:uppercase md:text-2xl">{title}</h1>
      </div>
      <div className="mb-4 text-right text-xs">
        <Link href={href({ cancelados: showCancelled ? '0' : '1' })} className="text-cocoa underline-offset-4 hover:underline">
          {showCancelled ? 'Ocultar cancelados' : 'Mostrar cancelados'}
        </Link>
      </div>

      {view === 'dia' && (
        <div className="space-y-2">
          {blocksOn(d).map((b) => <BlockRow key={b.id} b={b} />)}
          {(byDay.get(d) ?? []).length === 0 && blocksOn(d).length === 0 && <EmptyState>Nenhum atendimento neste dia.</EmptyState>}
          {(byDay.get(d) ?? []).map((a) => <AppointmentRow key={a.id} a={a} showMoney={role === 'owner'} />)}
        </div>
      )}

      {view === 'semana' && (
        <div className="grid gap-3 lg:grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => addDays(r.from, i)).map((day) => {
            const items = byDay.get(day) ?? [];
            const isToday = day === today;
            return (
              <div key={day} className={`rounded-2xl border bg-white p-3 ${isToday ? 'border-rose' : 'border-line'}`}>
                <Link href={href({ v: 'dia', d: day })} className="mb-2 flex items-baseline justify-between lg:block">
                  <span className="text-xs tracking-[0.12em] text-muted uppercase">{WEEKDAYS_SHORT[weekdayOf(day)]}</span>
                  <span className={`font-display text-xl font-medium lg:block ${isToday ? 'text-rose-deep' : ''}`}>{day.slice(8)}</span>
                </Link>
                <div className="space-y-1.5">
                  {blocksOn(day).length > 0 && <p className="flex items-center gap-1 rounded-lg bg-porcelain px-2 py-1 text-[0.7rem] text-muted"><Ban className="size-3" /> Bloqueio</p>}
                  {items.length === 0 && blocksOn(day).length === 0 && <p className="text-xs text-muted/70">—</p>}
                  {items.map((a) => (
                    <Link key={a.id} href={`/admin/agendamentos/${a.id}`} className="block rounded-xl border border-line px-2.5 py-2 text-xs transition hover:border-rose">
                      <p className="font-medium tabular-nums">{formatTime(a.starts_at)}</p>
                      <p className="truncate">{a.clients?.name ?? a.booked_name}</p>
                      <p className="truncate text-muted">{a.service_name}</p>
                      <div className="mt-1"><StatusBadge status={a.status} /></div>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view === 'mes' && (
        <div className="overflow-hidden rounded-2xl border border-line bg-white">
          <div className="grid grid-cols-7 border-b border-line bg-porcelain/50 text-center text-[0.68rem] tracking-[0.12em] text-muted uppercase">
            {[1, 2, 3, 4, 5, 6, 0].map((w) => <div key={w} className="py-2">{WEEKDAYS_SHORT[w]}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: 42 }, (_, i) => addDays(r.from, i)).map((day) => {
              const items = byDay.get(day) ?? [];
              const inMonth = day.slice(0, 7) === d.slice(0, 7);
              const blocked = blocksOn(day).length > 0;
              return (
                <Link key={day} href={href({ v: 'dia', d: day })}
                  className={`min-h-16 border-r border-b border-line p-1.5 text-left transition hover:bg-porcelain/60 md:min-h-24 md:p-2 ${inMonth ? '' : 'bg-porcelain/30 text-muted/60'} ${blocked ? 'bg-[repeating-linear-gradient(135deg,transparent,transparent_6px,rgba(168,146,121,0.08)_6px,rgba(168,146,121,0.08)_12px)]' : ''}`}>
                  <span className={`inline-grid size-6 place-items-center rounded-full text-xs ${day === today ? 'bg-ink text-ivory' : ''}`}>{Number(day.slice(8))}</span>
                  {items.length > 0 && (
                    <>
                      <span className="mt-1 block text-[0.65rem] font-medium text-rose-deep md:hidden">{items.length} at.</span>
                      <div className="mt-1 hidden space-y-0.5 md:block">
                        {items.slice(0, 3).map((a) => (
                          <p key={a.id} className={`truncate rounded px-1 text-[0.7rem] ${a.status === 'pending' ? 'bg-[#fbf0dc]' : 'bg-porcelain'}`}>
                            {formatTime(a.starts_at)} {(a.clients?.name ?? a.booked_name).split(' ')[0]}
                          </p>
                        ))}
                        {items.length > 3 && <p className="px-1 text-[0.68rem] text-muted">+{items.length - 3}</p>}
                      </div>
                    </>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function shiftMonth(d: string, n: number) {
  const [y, m] = d.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  return t.toISOString().slice(0, 10);
}

function BlockRow({ b }: { b: Block }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-dashed border-taupe/50 bg-porcelain/50 p-3.5 text-sm text-cocoa">
      <Ban className="size-4 text-taupe" />
      <span>Bloqueado {formatTime(b.starts_at)}–{formatTime(b.ends_at)}{b.reason ? ` · ${b.reason}` : ''}</span>
    </div>
  );
}
