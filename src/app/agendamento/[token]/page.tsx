import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { CalendarCheck2, Hourglass, CircleX, Info } from 'lucide-react';
import { z } from 'zod';
import { isConfigured } from '@/lib/env';
import { serviceClient } from '@/lib/supabase/service';
import { getSettings } from '@/lib/public-data';
import { allow, requesterKey } from '@/lib/rate-limit';
import { formatBRL, formatDuration, formatDateLongYear, formatTime, STATUS_LABEL, whatsappLink } from '@/lib/format';
import type { PublicBooking } from '@/lib/types';
import { safeHttpsUrl, text } from '@/lib/site';
import { SiteHeader } from '@/components/site/chrome';
import { SetupNotice } from '@/components/site/setup-notice';
import { WhatsAppIcon } from '@/components/site/brand-icons';
import { ManageBooking } from '@/components/booking/manage-booking';
import { CopyLink } from '@/components/booking/copy-link';
import { PixDeposit } from '@/components/booking/pix-deposit';
import { PIX_KEY_LABEL, displayPixKey, pixPayload } from '@/lib/pix';

export const metadata: Metadata = { title: 'Seu agendamento', robots: { index: false, follow: false } };

export default async function BookingPage({ params, searchParams }: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ novo?: string }>;
}) {
  if (!isConfigured()) return <SetupNotice />;
  const [{ token }, { novo }] = await Promise.all([params, searchParams]);
  const parsed = z.uuid().safeParse(token);
  if (!parsed.success) notFound();
  if (!(await allow('view', await requesterKey(), 120, 600))) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
        <h1 className="display text-2xl">Um momento</h1>
        <p className="mt-4 text-cocoa">Muitas consultas em pouco tempo. Tente novamente em alguns minutos.</p>
      </main>
    );
  }

  const [{ data, error }, settings] = await Promise.all([
    serviceClient().rpc('get_booking', { p_token: parsed.data }),
    getSettings(),
  ]);
  if (error || !data) notFound();
  const b = data as PublicBooking;
  const isNew = novo === '1';
  const wa = whatsappLink(settings.whatsapp_number,
    `Olá! Sou ${b.name}. Sobre meu agendamento ${b.code}: ${b.service_name} em ${formatDateLongYear(b.starts_at)} às ${formatTime(b.starts_at)}.`);

  const tone = {
    pending: { icon: Hourglass, title: isNew ? 'Solicitação enviada!' : 'Aguardando confirmação', color: 'bg-blush/50 text-rose-deep' },
    confirmed: { icon: CalendarCheck2, title: isNew ? 'Agendamento confirmado!' : 'Horário confirmado', color: 'bg-[#e6efe6] text-[#4d7a52]' },
    completed: { icon: CalendarCheck2, title: 'Atendimento concluído', color: 'bg-porcelain text-cocoa' },
    cancelled: { icon: CircleX, title: 'Agendamento cancelado', color: 'bg-porcelain text-cocoa' },
    no_show: { icon: CircleX, title: 'Agendamento encerrado', color: 'bg-porcelain text-cocoa' },
  }[b.status];
  const Icon = tone.icon;
  const active = b.status === 'pending' || b.status === 'confirmed';
  const hasRules = !!text(settings.salon_rules);
  const address = text(settings.address_line);
  const maps = safeHttpsUrl(settings.maps_url);

  // Sinal pelo Pix: aparece enquanto o agendamento está ativo e o Pix ainda não foi conferido como recebido.
  const deposit = Number(b.deposit_due ?? 0);
  const pixKey = text(settings.pix_key);
  const pixType = settings.pix_key_type;
  const showPix = active && deposit > 0 && !!pixKey && !!pixType && !b.deposit_paid;
  const pixState = b.pix_check === 'not_found' ? 'not_found' : b.pix_reported_at ? 'reported' : 'waiting';
  const pixCode = showPix && pixKey
    ? pixPayload({ key: pixKey, holder: settings.pix_holder ?? '', city: settings.pix_city ?? '', amount: deposit, txid: b.code })
    : null;

  return (
    <>
      <SiteHeader settings={settings} minimal />
      <main id="conteudo" className="min-h-[calc(100dvh-4rem)] bg-gradient-to-b from-ivory to-porcelain/60 px-5 pt-10 pb-20">
        <div className="mx-auto max-w-lg">
          <div className="animate-fade-up text-center">
            <div className={`mx-auto grid size-16 place-items-center rounded-full ${tone.color}`}>
              <Icon className="size-7" strokeWidth={1.5} />
            </div>
            <h1 className="display mt-5 text-2xl md:text-3xl">{tone.title}</h1>
            {isNew && <p className="mt-3 text-cocoa">Obrigada, {b.name.split(' ')[0]}!</p>}
          </div>

          <div className="card mt-8 animate-fade-up overflow-hidden">
            <div className="flex items-center justify-between bg-porcelain/60 px-5 py-3">
              <span className="text-xs tracking-[0.14em] text-muted uppercase">Código</span>
              <span className="font-mono text-sm font-medium tracking-wider">{b.code}</span>
            </div>
            <dl className="divide-y divide-line text-sm">
              <Row label="Cliente" value={b.name} />
              <Row label="Procedimento" value={b.service_name} />
              <Row label="Data" value={formatDateLongYear(b.starts_at)} />
              <Row label="Horário" value={`${formatTime(b.starts_at)} · ${formatDuration(b.duration_minutes)}`} />
              <Row label="Valor" value={formatBRL(b.total_price)} strong />
              <Row label="Situação" value={STATUS_LABEL[b.status]} />
            </dl>
          </div>

          {showPix && pixKey && pixType && (
            <PixDeposit token={parsed.data} amount={formatBRL(deposit)} code={pixCode} state={pixState}
              keyLabel={PIX_KEY_LABEL[pixType]} keyDisplay={displayPixKey(pixType, pixKey)} keyValue={pixKey}
              holder={text(settings.pix_holder)} />
          )}
          {active && deposit > 0 && b.deposit_paid && (
            <p className="mt-6 flex items-center justify-center gap-2 rounded-2xl bg-[#e6efe6] p-4 text-sm text-[#3f6b44]"><CalendarCheck2 className="size-4" aria-hidden /> Sinal de {formatBRL(deposit)} recebido. Obrigada!</p>
          )}

          {active && (
            <div className="mt-6 space-y-3 rounded-2xl border border-line bg-white/70 p-5 text-sm leading-relaxed text-cocoa">
              <p className="flex items-center gap-2 font-medium text-ink"><Info className="size-4 text-rose-deep" /> Orientações</p>
              {b.status === 'pending' ? (
                <p>{showPix
                  ? 'Seu horário já está reservado. Ele é confirmado depois que a profissional conferir o Pix do sinal.'
                  : 'Seu horário já está reservado e aguarda a confirmação da profissional. Você receberá o retorno pelo WhatsApp informado.'}</p>
              ) : (
                <p>Seu horário está confirmado. Chegue no horário marcado.</p>
              )}
              {!showPix && !b.deposit_paid && settings.deposit_amount && Number(settings.deposit_amount) > 0 && (
                <p>Para garantir o horário é solicitado um sinal de <strong className="text-ink">{formatBRL(settings.deposit_amount)}</strong>, descontado do valor total. Os pagamentos são combinados diretamente com a profissional — o site não faz cobranças.</p>
              )}
              {settings.booking_instructions && <p className="whitespace-pre-line">{settings.booking_instructions}</p>}
              {address && (
                <p>
                  <span className="font-medium text-ink">Endereço:</span> {address}
                  {maps && <> · <a href={maps} target="_blank" rel="noopener noreferrer" className="text-rose-deep underline underline-offset-2">abrir no mapa</a></>}
                </p>
              )}
              {hasRules && (
                <p>Confira as <Link href="/#regras" className="text-rose-deep underline underline-offset-2">regras do salão</Link> sobre chegada, atrasos e remarcações.</p>
              )}
              <p className="text-xs text-muted">Guarde este link: por ele você consulta{b.can_reschedule ? ', remarca' : ''}{b.can_cancel ? ' ou cancela' : ''} seu agendamento.</p>
              <CopyLink />
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3">
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary py-4">
                <WhatsAppIcon className="size-4" /> Falar no WhatsApp
              </a>
            )}
            {active && (b.can_cancel || b.can_reschedule) && (
              <ManageBooking token={parsed.data} serviceId={b.service_id} canCancel={b.can_cancel} canReschedule={b.can_reschedule} hasRules={hasRules} />
            )}
            {active && !b.can_cancel && !b.can_reschedule && (
              <p className="text-center text-xs text-muted">Para alterar ou cancelar, fale pelo WhatsApp.</p>
            )}
            <Link href="/" className="btn-ghost">Voltar ao site</Link>
          </div>
        </div>
      </main>
    </>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 py-3.5">
      <dt className="text-muted">{label}</dt>
      <dd className={`text-right first-letter:uppercase ${strong ? 'text-base font-medium' : ''}`}>{value}</dd>
    </div>
  );
}
