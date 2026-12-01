'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, ChevronRight, Clock, Info, Loader2, ShieldCheck, Sparkles } from 'lucide-react';
import { submitBooking } from '@/app/agendar/actions';
import { formatBRL, formatPlainDate, formatTime, maskPhone, normalizePhone, serviceDuration } from '@/lib/format';
import type { Service } from '@/lib/types';
import { DateSlotPicker } from './date-slot-picker';
import { WhatsAppIcon } from '@/components/site/brand-icons';

type Props = {
  services: Service[];
  initialServiceId: string | null;
  autoConfirm: boolean;
  whatsappUrl: string | null;
  /** Valor do sinal cadastrado nas configurações (apenas informativo). */
  depositAmount?: string | null;
  /** Há regras do salão publicadas na página inicial. */
  hasRules?: boolean;
  /** Sinal pago pelo Pix depois de solicitar (quando a chave Pix está cadastrada). */
  pixDeposit?: string | null;
};

const STORAGE_KEY = 'pb-booking-draft';
const STEPS = ['Procedimento', 'Dia e horário', 'Seus dados'];

export function BookingFlow({ services, initialServiceId, autoConfirm, whatsappUrl, depositAmount = null, hasRules = false, pixDeposit = null }: Props) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [touched, setTouched] = useState({ name: false, phone: false });
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [pending, start] = useTransition();
  const [ready, setReady] = useState(false);
  const sending = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // Restaura o rascunho (sobrevive a recarregar a página) — fica só nesta aba.
  useEffect(() => {
    try {
      const d = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
      const sid = initialServiceId && services.some((s) => s.id === initialServiceId) ? initialServiceId : d?.serviceId;
      if (sid && services.some((s) => s.id === sid)) {
        setServiceId(sid);
        setStep(1);
        if (d?.serviceId === sid && d?.date) {
          setDate(d.date);
          if (d.slot) {
            setSlot(d.slot);
            setStep(2);
          }
        }
      }
      if (d) {
        setName(d.name ?? '');
        setPhone(d.phone ?? '');
        setNotes(d.notes ?? '');
      }
    } catch {}
    setReady(true);
  }, [initialServiceId, services]);

  useEffect(() => {
    if (!ready) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ serviceId, date, slot, name, phone, notes }));
    } catch {}
  }, [ready, serviceId, date, slot, name, phone, notes]);

  // Ao trocar de etapa: volta ao topo e leva o foco ao título (leitores de tela anunciam a etapa).
  useEffect(() => {
    if (!ready) return;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    heading.current?.focus({ preventScroll: true });
  }, [step, ready]);

  const service = services.find((s) => s.id === serviceId) ?? null;
  const pixAmount = service && pixDeposit ? Math.min(Number(pixDeposit), Number(service.price)) : 0;
  const phoneOk = normalizePhone(phone) !== null;
  const nameOk = name.trim().length >= 2;
  const canSubmit = !!service && !!slot && nameOk && phoneOk && consent && !pending;
  const deposit = depositAmount && Number(depositAmount) > 0 ? depositAmount : null;
  const missing = [
    !nameOk && 'seu nome',
    !phoneOk && 'um WhatsApp válido com DDD',
    !consent && 'a autorização de uso dos dados',
  ].filter(Boolean) as string[];

  function chooseService(id: string) {
    if (id !== serviceId) {
      setDate(null);
      setSlot(null);
    }
    setServiceId(id);
    setError(null);
    setStep(1);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched({ name: true, phone: true });
    if (!service || !slot || !canSubmit || sending.current) return;
    sending.current = true;
    setError(null);
    start(async () => {
      try {
        const r = await submitBooking({ serviceId: service.id, startsAt: slot, name, phone, notes, consent, website });
        if (r.ok && r.data) {
          try { sessionStorage.removeItem(STORAGE_KEY); } catch {}
          router.push(`/agendamento/${r.data.token}?novo=1`);
          return; // mantém o botão travado até a navegação
        }
        if (!r.ok) {
          setError(r.error);
          if (r.error.includes('não está mais disponível')) {
            setSlot(null);
            setRefreshKey((k) => k + 1);
            setStep(1);
          }
        }
      } catch {
        setError('Não foi possível enviar agora. Confira sua conexão e tente de novo. Seus dados continuam preenchidos.');
      }
      sending.current = false;
    });
  }

  if (!ready) {
    return (
      <div className="flex justify-center py-24" aria-busy="true">
        <Loader2 className="size-6 animate-spin text-taupe" />
        <span className="sr-only">Carregando agenda…</span>
      </div>
    );
  }

  const title = (t: string) => (
    <h1 ref={heading} tabIndex={-1} className="display text-2xl outline-none md:text-3xl">{t}</h1>
  );

  return (
    <div className="mx-auto max-w-2xl px-5 pt-6 pb-16 md:pt-10">
      {/* Progresso */}
      <ol className="mb-8 flex items-center gap-2" aria-label="Etapas do agendamento">
        {STEPS.map((label, i) => (
          <li key={label} className="flex flex-1 flex-col gap-2" aria-current={i === step ? 'step' : undefined}>
            <span className={`h-1.5 rounded-full transition-colors duration-500 ${i <= step ? "bg-gradient-to-r from-hot to-rose-deep" : "bg-line"}`} />
            <span className={`flex items-center gap-1 text-[0.65rem] font-semibold tracking-[0.12em] uppercase ${i === step ? "text-rose-deep" : "text-muted"}`}>
              {i < step && <Check aria-hidden className="size-3 text-rose-deep" />}
              <span className="sr-only">Etapa {i + 1} de {STEPS.length}: </span>{label}
            </span>
          </li>
        ))}
      </ol>

      {error && (
        <div role="alert" className="mb-6 flex animate-fade-in items-start gap-3 rounded-2xl border border-rose/40 bg-blush/30 p-4 text-sm text-ink">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-rose-deep" />
          <span>{error}</span>
        </div>
      )}

      {/* Etapa 1 — procedimento */}
      {step === 0 && (
        <section className="animate-fade-up">
          {title('Qual procedimento?')}
          <p className="mt-2 text-sm text-cocoa">Veja o valor e a duração antes de escolher o horário.</p>
          {services.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-dashed border-line bg-white p-6 text-center text-sm leading-relaxed text-cocoa">
              <Sparkles aria-hidden className="mx-auto mb-3 size-5 text-taupe" strokeWidth={1.4} />
              Nenhum procedimento está disponível para agendamento online no momento.
              {whatsappUrl && (
                <div className="mt-4">
                  <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="btn-outline btn-sm"><WhatsAppIcon className="size-4" /> Falar no WhatsApp</a>
                </div>
              )}
            </div>
          ) : (
            <ul className="mt-6 space-y-3">
              {services.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => chooseService(s.id)}
                    className={`card group flex w-full items-center gap-4 p-4 text-left transition hover:border-rose ${serviceId === s.id ? 'border-rose-deep ring-2 ring-blush' : ''}`}>
                    <div className="relative size-16 shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-blush to-rose">
                      {s.image_url ? <Image src={s.image_url} alt="" fill sizes="64px" className="object-cover" />
                        : <Sparkles aria-hidden className="absolute inset-0 m-auto size-5 text-white" strokeWidth={1.4} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-xl leading-tight font-semibold">{s.name}</p>
                      {s.description && <p className="mt-0.5 line-clamp-2 text-[0.82rem] text-cocoa">{s.description}</p>}
                      <p className="mt-1.5 flex items-center gap-3 text-sm">
                        <span className="font-bold text-rose-deep">{formatBRL(s.price)}</span>
                        <span className="flex items-center gap-1 text-muted"><Clock aria-hidden className="size-3.5" />{serviceDuration(s)}</span>
                      </p>
                    </div>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-muted transition group-hover:translate-x-0.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {services.length > 0 && deposit && (
            <p className="mt-5 text-center text-xs leading-relaxed text-muted">
              Sinal de {formatBRL(deposit)} para confirmar o horário, descontado do valor do procedimento.
            </p>
          )}
        </section>
      )}

      {/* Etapa 2 — data e hora */}
      {step === 1 && service && (
        <section className="animate-fade-up">
          <button type="button" onClick={() => setStep(0)} className="mb-4 inline-flex min-h-10 items-center gap-1 text-sm text-cocoa hover:text-ink">
            <ArrowLeft className="size-4" /> Trocar procedimento
          </button>
          {title('Quando fica melhor?')}
          <ServiceSummary service={service} />
          <div className="mt-7">
            <DateSlotPicker
              serviceId={service.id}
              selected={{ date, slot }}
              refreshKey={refreshKey}
              onDate={(d) => { setDate(d); setSlot(null); setError(null); }}
              onSlot={(s) => { setSlot(s); setError(null); setStep(2); }}
              emptyHint={whatsappUrl && (
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="btn-outline btn-sm"><WhatsAppIcon className="size-4" /> Consultar pelo WhatsApp</a>
              )}
            />
          </div>
        </section>
      )}

      {/* Etapa 3 — dados */}
      {step === 2 && service && slot && date && (
        <form onSubmit={submit} className="animate-fade-up" noValidate aria-busy={pending}>
          <button type="button" onClick={() => setStep(1)} className="mb-4 inline-flex min-h-10 items-center gap-1 text-sm text-cocoa hover:text-ink">
            <ArrowLeft className="size-4" /> Trocar dia ou horário
          </button>
          {title('Seus dados')}

          <div className="card mt-5 divide-y divide-line">
            <SummaryRow label="Procedimento" value={service.name} />
            <SummaryRow label="Data" value={formatPlainDate(date)} />
            <SummaryRow label="Horário" value={`${formatTime(slot)} · ${serviceDuration(service)}`} />
            <SummaryRow label="Valor" value={formatBRL(service.price)} strong />
            {pixAmount > 0
              ? <SummaryRow label="Sinal pelo Pix (descontado do valor)" value={formatBRL(pixAmount)} />
              : deposit && <SummaryRow label="Sinal (descontado do valor)" value={formatBRL(deposit)} />}
          </div>

          <div className="mt-7 space-y-5">
            <div>
              <label htmlFor="name" className="label">Nome</label>
              <input id="name" className="field" autoComplete="name" required minLength={2} maxLength={80}
                value={name} onChange={(e) => setName(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                placeholder="Como podemos te chamar?" aria-invalid={touched.name && !nameOk} aria-describedby={touched.name && !nameOk ? 'name-error' : undefined} />
              {touched.name && !nameOk && <p id="name-error" className="mt-1 text-xs text-rose-deep">Informe seu nome (mínimo de 2 letras).</p>}
            </div>
            <div>
              <label htmlFor="phone" className="label">WhatsApp</label>
              <input id="phone" className="field" type="tel" inputMode="tel" autoComplete="tel-national" required
                value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                placeholder="(11) 90000-0000"
                aria-invalid={phone.length > 0 && !phoneOk} aria-describedby="phone-hint" />
              {(touched.phone || phone.length > 13) && !phoneOk
                ? <p id="phone-hint" className="mt-1 text-xs text-rose-deep">Confira o número com DDD.</p>
                : <p id="phone-hint" className="mt-1 text-xs text-muted">Usado só para falar sobre este agendamento.</p>}
            </div>
            <div>
              <label htmlFor="notes" className="label">Observações <span className="normal-case tracking-normal text-muted">(opcional)</span></label>
              <textarea id="notes" className="field min-h-24 resize-y" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: modelo que gostaria, se é manutenção…" aria-describedby="notes-count" />
              <p id="notes-count" className="mt-1 text-right text-[0.7rem] text-muted tabular-nums">{notes.length}/500</p>
            </div>
            {/* isca para robôs */}
            <div className="hidden" aria-hidden="true">
              <label htmlFor="website">Site</label>
              <input id="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </div>

            {(deposit || hasRules) && (
              <div className="rounded-2xl border border-line bg-white p-4 text-sm leading-relaxed text-cocoa">
                <p className="flex items-center gap-2 font-medium text-ink"><Info aria-hidden className="size-4 text-rose-deep" /> Antes de confirmar</p>
                {pixAmount > 0 ? (
                  <p className="mt-2">
                    Depois de solicitar, aparece o <strong className="font-medium text-ink">Pix do sinal de {formatBRL(pixAmount)}</strong> para garantir o horário. É só copiar o código, pagar no app do banco e tocar em “Já fiz o Pix”.
                  </p>
                ) : deposit && (
                  <p className="mt-2">
                    Para garantir o horário é solicitado um sinal de <strong className="font-medium text-ink">{formatBRL(deposit)}</strong>, descontado do valor total.
                    O pagamento é combinado diretamente com a profissional. O site não faz cobranças.
                  </p>
                )}
                {hasRules && (
                  <p className="mt-2">
                    Leia as <Link href="/#regras" target="_blank" className="underline underline-offset-2 hover:text-ink">regras do salão</Link> (atrasos, remarcações e sinal).
                  </p>
                )}
              </div>
            )}

            <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-porcelain/70 p-4 text-sm text-cocoa">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-rose-deep" />
              <span>
                Autorizo o uso do meu nome e telefone apenas para este agendamento e contato sobre ele, conforme a{' '}
                <Link href="/privacidade" target="_blank" className="underline underline-offset-2">política de privacidade</Link>.
              </span>
            </label>
          </div>

          <div className="mt-7">
            <button type="submit" disabled={!canSubmit} className="btn-primary w-full py-4">
              {pending ? <><Loader2 className="size-4 animate-spin" /> Enviando…</> : <><Check className="size-4" /> {autoConfirm ? 'Confirmar agendamento' : 'Solicitar agendamento'}</>}
            </button>
            {!pending && missing.length > 0 && (
              <p className="mt-2 text-center text-[0.72rem] text-muted" aria-live="polite">Para continuar, informe {joinPt(missing)}.</p>
            )}
            {!autoConfirm && missing.length === 0 && (
              <p className="mt-2 text-center text-[0.72rem] text-muted">Seu horário fica reservado enquanto aguarda a confirmação.</p>
            )}
            <p className="mt-4 flex items-center justify-center gap-1.5 text-[0.7rem] text-muted">
              <ShieldCheck aria-hidden className="size-3.5" /> Sem cadastro e sem pagamento pelo site.
            </p>
          </div>
        </form>
      )}
    </div>
  );
}

function joinPt(items: string[]) {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}

function ServiceSummary({ service }: { service: Service }) {
  return (
    <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-sm shadow-card">
      <span className="font-medium">{service.name}</span>
      <span className="flex shrink-0 items-center gap-3 text-cocoa">
        <span className="flex items-center gap-1"><Clock aria-hidden className="size-3.5" />{serviceDuration(service)}</span>
        <span className="font-medium text-ink">{formatBRL(service.price)}</span>
      </span>
    </div>
  );
}

function SummaryRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
      <span className="text-muted">{label}</span>
      <span className={`text-right first-letter:uppercase ${strong ? 'text-base font-medium' : ''}`}>{value}</span>
    </div>
  );
}
