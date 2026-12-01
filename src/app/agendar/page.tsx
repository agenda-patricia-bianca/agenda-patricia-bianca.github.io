import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarClock } from 'lucide-react';
import { isConfigured } from '@/lib/env';
import { getActiveServices, getSettings } from '@/lib/public-data';
import { whatsappLink } from '@/lib/format';
import { text } from '@/lib/site';
import { BookingFlow } from '@/components/booking/booking-flow';
import { SiteHeader } from '@/components/site/chrome';
import { SetupNotice } from '@/components/site/setup-notice';
import { WhatsAppIcon } from '@/components/site/brand-icons';

export const metadata: Metadata = {
  title: 'Agendar horário',
  description: 'Escolha o procedimento, o dia e o horário disponíveis e reserve online.',
};

export default async function AgendarPage({ searchParams }: { searchParams: Promise<{ servico?: string }> }) {
  if (!isConfigured()) return <SetupNotice />;
  const [{ servico }, settings, services] = await Promise.all([searchParams, getSettings(), getActiveServices()]);
  const wa = whatsappLink(settings.whatsapp_number, 'Olá! Gostaria de agendar um horário.');

  return (
    <>
      <SiteHeader settings={settings} minimal />
      <main id="conteudo" className="min-h-[calc(100dvh-4rem)] bg-gradient-to-b from-ivory to-porcelain/60">
        {settings.booking_enabled ? (
          <BookingFlow
            services={services}
            initialServiceId={servico ?? null}
            autoConfirm={settings.auto_confirm}
            whatsappUrl={wa}
            depositAmount={settings.deposit_amount}
            pixDeposit={settings.pix_key && settings.pix_key_type && Number(settings.deposit_amount) > 0 ? settings.deposit_amount : null}
            hasRules={!!text(settings.salon_rules)}
          />
        ) : (
          <div className="mx-auto max-w-md px-6 py-24 text-center">
            <div className="mx-auto grid size-14 place-items-center rounded-full bg-porcelain text-rose-deep">
              <CalendarClock className="size-6" strokeWidth={1.5} aria-hidden />
            </div>
            <h1 className="display mt-6 text-2xl">Agenda online pausada</h1>
            <p className="mt-4 leading-relaxed text-cocoa">No momento os agendamentos estão sendo feitos diretamente comigo.</p>
            <div className="mt-8 flex flex-col items-center gap-3">
              {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary"><WhatsAppIcon className="size-4" /> Falar no WhatsApp</a>}
              <Link href="/" className="btn-ghost">Voltar ao início</Link>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
