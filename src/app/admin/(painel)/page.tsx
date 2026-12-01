import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Info, Plus } from 'lucide-react';
import { requireAdminPage } from '@/lib/auth';
import { addDays, formatBRL, formatPlainDate, spDate, spToISO, TZ } from '@/lib/format';
import type { Appointment } from '@/lib/types';
import { AppointmentRow, APPOINTMENT_SELECT } from '@/components/admin/appointment-row';
import { EmptyState, Section } from '@/components/admin/page-header';

export const metadata: Metadata = { title: 'Início' };

type Dashboard = {
  today_count: number;
  pending_approval: number;
  clients_total: number;
  clients_in_period: number;
  completed_count: number;
  appointments_count: number;
  expected_revenue: number | string | null;
  received: number | string | null;
  outstanding: number | string | null;
  outstanding_all: number | string | null;
};

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

function lastDayOfMonth(month: string) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

function shiftMonth(month: string, n: number) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ m?: string; aviso?: string }> }) {
  const { supabase, role } = await requireAdminPage();
  const sp = await searchParams;
  const owner = role === 'owner';
  const today = spDate();
  const currentMonth = today.slice(0, 7);
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.m ?? '') ? sp.m! : currentMonth;
  const from = `${month}-01`;
  const to = lastDayOfMonth(month);

  const [dash, todayRes, pendingRes, setup] = await Promise.all([
    supabase.rpc('admin_dashboard', { p_from: from, p_to: to }),
    supabase.from('appointments').select(APPOINTMENT_SELECT)
      .gte('starts_at', spToISO(today, '00:00')).lt('starts_at', spToISO(addDays(today, 1), '00:00'))
      .neq('status', 'cancelled').order('starts_at'),
    supabase.from('appointments').select(APPOINTMENT_SELECT)
      .eq('status', 'pending').gt('starts_at', new Date().toISOString()).order('starts_at').limit(12),
    owner ? loadSetup(supabase) : Promise.resolve(null),
  ]);

  const d = (dash.data ?? null) as Dashboard | null;
  const todayList = (todayRes.data ?? []) as unknown as Appointment[];
  const pendingList = (pendingRes.data ?? []) as unknown as Appointment[];
  const monthLabel = formatPlainDate(`${month}-15`, { month: 'long', year: 'numeric' });
  const isCurrent = month === currentMonth;
  const showMoney = owner && d?.expected_revenue != null;

  return (
    <div className="space-y-7">
      {sp.aviso === 'sem-permissao' && (
        <p role="status" className="flex items-start gap-2 rounded-xl border border-line bg-white px-4 py-3 text-sm text-cocoa">
          <Info className="mt-0.5 size-4 shrink-0 text-rose-deep" /> Essa área é exclusiva da proprietária.
        </p>
      )}

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-cocoa first-letter:uppercase">{formatPlainDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="display mt-1 text-2xl md:text-3xl">{greeting()}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label="Mês dos indicadores" className="flex items-center gap-1 rounded-full border border-line bg-white p-1">
            <Link href={`/admin?m=${shiftMonth(month, -1)}`} className="grid size-8 place-items-center rounded-full hover:bg-porcelain" aria-label="Mês anterior">
              <ChevronLeft className="size-4" />
            </Link>
            <span className="min-w-36 px-2 text-center text-sm first-letter:uppercase" aria-live="polite">{monthLabel}</span>
            <Link href={`/admin?m=${shiftMonth(month, 1)}`} className="grid size-8 place-items-center rounded-full hover:bg-porcelain" aria-label="Próximo mês">
              <ChevronRight className="size-4" />
            </Link>
          </nav>
          {!isCurrent && <Link href="/admin" className="btn-ghost btn-sm">Mês atual</Link>}
        </div>
      </header>

      {setup && setup.length > 0 && (
        <section className="rounded-2xl border border-taupe/30 bg-white p-5 md:p-6" aria-labelledby="setup-title">
          <h2 id="setup-title" className="text-xs font-medium tracking-[0.16em] text-cocoa uppercase">Para o site ficar completo</h2>
          <p className="mt-1 text-sm text-muted">Itens que dependem de você. O site só mostra o que estiver cadastrado aqui.</p>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {setup.map((s) => (
              <li key={s.href + s.label}>
                <Link href={s.href} className="group flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm transition hover:border-rose">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full border border-taupe/50 text-[0.7rem] text-taupe" aria-hidden>!</span>
                  <span className="flex-1">{s.label}</span>
                  <ChevronRight className="size-4 text-muted transition group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {d ? (
        <section aria-label="Indicadores">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Hoje" value={String(d.today_count)} hint={d.today_count === 1 ? 'atendimento' : 'atendimentos'} />
            <Stat label="Aguardando" value={String(d.pending_approval)} hint="para confirmar" highlight={d.pending_approval > 0} href={d.pending_approval > 0 ? '#pendentes' : undefined} />
            <Stat label="Clientes" value={String(d.clients_total)} hint={`${d.clients_in_period} ${d.clients_in_period === 1 ? 'atendida' : 'atendidas'} no mês`} />
            <Stat label="Concluídos" value={String(d.completed_count)} hint={`de ${d.appointments_count} no mês`} />
            {showMoney && (
              <>
                <Stat label="Faturamento previsto" value={formatBRL(d.expected_revenue)} hint="agendados no mês" money />
                <Stat label="Recebido" value={formatBRL(d.received)} hint="pagamentos no mês" money tone="good" />
                <Stat label="A receber" value={formatBRL(d.outstanding)} hint="dos agendados no mês" money tone={Number(d.outstanding) > 0 ? 'warn' : undefined} />
                <Stat label="Pendências totais" value={formatBRL(d.outstanding_all)} hint="confirmados + concluídos" money />
              </>
            )}
          </div>
        </section>
      ) : (
        <EmptyState>Não foi possível carregar os indicadores agora. Recarregue a página em instantes.</EmptyState>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Agenda de hoje" actions={<Link href="/admin/agenda" className="text-sm text-rose-deep underline-offset-4 hover:underline">Ver agenda</Link>}>
          {todayList.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line p-6 text-center text-sm text-cocoa">
              <CalendarDays className="size-5 text-taupe" strokeWidth={1.5} />
              Nenhum atendimento hoje.
              <Link href="/admin/agendamentos/novo" className="btn-outline btn-sm mt-2"><Plus className="size-4" /> Encaixar atendimento</Link>
            </div>
          ) : (
            <div className="space-y-2">{todayList.map((a) => <AppointmentRow key={a.id} a={a} showMoney={owner} />)}</div>
          )}
        </Section>

        <section id="pendentes" className="card scroll-mt-20 p-5 md:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-xs font-medium tracking-[0.16em] text-cocoa uppercase">Aguardando sua confirmação</h2>
            {pendingList.length > 0 && <span className="chip bg-[#fbf0dc] text-[#8a6420]">{pendingList.length}</span>}
          </div>
          {pendingList.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line p-6 text-center text-sm text-cocoa">
              <Check className="size-5 text-taupe" strokeWidth={1.5} />
              Tudo em dia: nenhum pedido pendente.
            </div>
          ) : (
            <div className="space-y-2">{pendingList.map((a) => <AppointmentRow key={a.id} a={a} showDate showMoney={owner} />)}</div>
          )}
        </section>
      </div>
    </div>
  );
}

type Supa = Awaited<ReturnType<typeof requireAdminPage>>['supabase'];

/** Pendências de configuração que impedem o site de ficar completo (só leitura). */
async function loadSetup(supabase: Supa) {
  const [services, hours, settings, pix] = await Promise.all([
    supabase.from('services').select('id').eq('is_active', true).is('archived_at', null).limit(1),
    supabase.from('business_hours').select('id').limit(1),
    supabase.from('settings').select('whatsapp_number,address_line,salon_rules,hero_image_url').eq('id', true).single(),
    supabase.from('settings').select('deposit_amount,pix_key').eq('id', true).maybeSingle(),
  ]);
  const items: { label: string; href: string }[] = [];
  if (!hours.error && (hours.data ?? []).length === 0) items.push({ label: 'Cadastrar o expediente (sem isso não há horários no site)', href: '/admin/horarios' });
  if (!services.error && (services.data ?? []).length === 0) items.push({ label: 'Conferir durações e ativar os serviços', href: '/admin/servicos' });
  const s = settings.data as { whatsapp_number: string | null; address_line: string | null; salon_rules: string | null; hero_image_url: string | null } | null;
  if (s) {
    if (!s.whatsapp_number) items.push({ label: 'Informar o WhatsApp de contato', href: '/admin/configuracoes' });
    if (!s.address_line) items.push({ label: 'Informar o endereço de atendimento', href: '/admin/configuracoes' });
    if (!s.salon_rules) items.push({ label: 'Publicar as regras do salão', href: '/admin/configuracoes' });
    if (!s.hero_image_url) items.push({ label: 'Enviar a foto de capa do site', href: '/admin/configuracoes' });
  }
  const p = pix.data as { deposit_amount: string | null; pix_key: string | null } | null;
  if (p && Number(p.deposit_amount) > 0 && !p.pix_key) items.push({ label: 'Cadastrar a chave Pix para receber o sinal', href: '/admin/configuracoes' });
  return items;
}

function Stat({ label, value, hint, highlight, href, money, tone }: {
  label: string; value: string; hint: string; highlight?: boolean; href?: string; money?: boolean; tone?: 'good' | 'warn';
}) {
  const color = tone === 'good' ? 'text-[#3f6b44]' : tone === 'warn' ? 'text-[#9a4a40]' : 'text-ink';
  const body = (
    <>
      <p className={`text-[0.68rem] font-medium tracking-[0.16em] uppercase ${highlight ? 'text-rose-deep' : 'text-muted'}`}>{label}</p>
      <p className={`mt-2 font-display font-medium tabular-nums ${money ? 'text-2xl md:text-[1.7rem]' : 'text-3xl'} ${color}`}>{value}</p>
      <p className="mt-0.5 text-xs text-muted">{hint}</p>
    </>
  );
  const cls = `block h-full rounded-2xl border p-4 md:p-5 ${highlight ? 'border-rose/50 bg-blush/30' : 'border-line bg-white'}`;
  return href ? <Link href={href} className={`${cls} transition hover:border-rose-deep`}>{body}</Link> : <div className={cls}>{body}</div>;
}
