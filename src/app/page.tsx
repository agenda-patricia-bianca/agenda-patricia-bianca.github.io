import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, CalendarHeart, Clock, Flower2, Info, MapPin, Sparkles } from 'lucide-react';
import { isConfigured } from '@/lib/env';
import { getActiveServices, getBusinessHours, getGallery, getSettings } from '@/lib/public-data';
import { formatBRL, formatDuration, WEEKDAYS, whatsappLink } from '@/lib/format';
import { instagramHandle, parseRules, safeHttpsUrl, text } from '@/lib/site';
import { InstagramIcon, WhatsAppIcon } from '@/components/site/brand-icons';
import { Reveal } from '@/components/site/reveal';
import { SetupNotice } from '@/components/site/setup-notice';
import { SiteFooter, SiteHeader, type NavItem } from '@/components/site/chrome';
import type { BusinessHour } from '@/lib/types';

export default async function HomePage() {
  if (!isConfigured()) return <SetupNotice />;
  const [settings, services, gallery, hours] = await Promise.all([
    getSettings(),
    getActiveServices(),
    getGallery(),
    getBusinessHours(),
  ]);

  const firstName = settings.business_name.split(' ')[0];
  const wa = whatsappLink(settings.whatsapp_number, `Olá, ${firstName}! Vim pelo site.`);
  const ig = safeHttpsUrl(settings.instagram_url);
  const igHandle = instagramHandle(ig);
  const maps = safeHttpsUrl(settings.maps_url);
  const hero = safeHttpsUrl(settings.hero_image_url);
  const aboutImg = safeHttpsUrl(settings.about_image_url);
  const tagline = text(settings.tagline);
  const about = text(settings.about_text);
  const address = text(settings.address_line);
  const addressDetails = text(settings.address_details);
  const serviceInfo = text(settings.service_info);
  const deposit = settings.deposit_amount && Number(settings.deposit_amount) > 0 ? settings.deposit_amount : null;
  const { rules, notes: ruleNotes } = parseRules(settings.salon_rules);
  const hasRules = rules.length > 0 || ruleNotes.length > 0;
  const canBook = settings.booking_enabled && services.length > 0;
  const minPrice = services.length ? Math.min(...services.map((s) => Number(s.price))) : null;

  const hasGallery = gallery.length > 0 || !!ig;
  const hasContact = !!(address || serviceInfo || hours.length > 0 || wa || ig);

  const nav: NavItem[] = [
    ...(about ? [{ href: '/#sobre', label: 'Sobre' }] : []),
    { href: '/#servicos', label: 'Serviços' },
    ...(hasGallery ? [{ href: '/#trabalhos', label: 'Trabalhos' }] : []),
    ...(hasRules ? [{ href: '/#regras', label: 'Regras' }] : []),
    ...(hasContact ? [{ href: '/#contato', label: 'Contato' }] : []),
  ];

  // Título da abertura: a frase da marca com a última palavra em destaque.
  const headline = tagline ?? 'Seu horário, em poucos toques.';
  const words = headline.split(' ');
  const lastWord = words.pop() ?? '';
  const featured = services.slice(0, 2);

  return (
    <>
      <SiteHeader settings={settings} nav={nav} />

      <main id="conteudo">
        {/* ---------------- ABERTURA ---------------- */}
        <section className="relative overflow-hidden bg-gradient-to-b from-porcelain via-ivory to-white">
          <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full bg-hot/25 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute top-1/2 -left-32 size-72 rounded-full bg-blush/60 blur-3xl" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 pt-10 pb-16 md:grid-cols-[1fr_1.05fr] md:gap-14 md:pt-16 md:pb-24">
            {/* imagem / cartão da marca */}
            <div className="animate-fade-in relative order-2 mx-auto w-full max-w-[21rem] md:order-1 md:max-w-md">
              <div className="relative aspect-[4/5] overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-hot via-rose to-blush shadow-soft">
                {hero ? (
                  <Image src={hero} alt={`Unhas feitas por ${settings.business_name}`} fill priority
                    sizes="(max-width: 768px) 88vw, 448px" className="object-cover" />
                ) : (
                  <div aria-hidden className="flex h-full flex-col items-center justify-center gap-4 text-white">
                    <div className="grid size-32 place-items-center rounded-full bg-white/20 ring-1 ring-white/50 backdrop-blur-sm">
                      <Flower2 className="size-14" strokeWidth={1.4} />
                    </div>
                    <span className="font-display text-4xl font-bold tracking-tight lowercase">{firstName}</span>
                    <span className="text-xs font-semibold tracking-[0.3em] uppercase opacity-90">nail designer</span>
                  </div>
                )}
              </div>
              {featured[0] && (
                <span aria-hidden className="absolute -top-3 -left-3 animate-float rounded-full bg-white px-4 py-2 text-sm font-semibold text-rose-deep shadow-card md:-left-6">
                  ✨ {featured[0].name}
                </span>
              )}
              {featured[1] && (
                <span aria-hidden className="absolute -right-2 bottom-16 animate-float rounded-full bg-white px-4 py-2 text-sm font-semibold text-rose-deep shadow-card [animation-delay:1.5s] md:-right-6">
                  💅 {featured[1].name}
                </span>
              )}
              {minPrice !== null && (
                <span aria-hidden className="absolute -bottom-5 left-6 grid size-24 rotate-[-8deg] place-items-center rounded-full bg-ink text-center text-white shadow-soft">
                  <span className="text-[0.62rem] leading-tight font-medium uppercase opacity-80">a partir de<br />
                    <span className="font-display text-lg font-bold normal-case opacity-100">{formatBRL(minPrice)}</span>
                  </span>
                </span>
              )}
            </div>

            {/* texto */}
            <div className="animate-fade-up order-1 text-center md:order-2 md:text-left">
              <p className="eyebrow"><Flower2 aria-hidden className="size-3.5" /> {settings.business_name} · Nail designer</p>
              <h1 className="mt-6 font-display text-[2.9rem] leading-[0.98] font-extrabold tracking-tight text-ink sm:text-6xl md:text-[4.6rem]">
                {words.join(' ')}{words.length > 0 && ' '}
                <span className="bg-gradient-to-r from-hot to-rose-deep bg-clip-text text-transparent">{lastWord}</span>
              </h1>
              <p className="mx-auto mt-6 max-w-md text-lg leading-relaxed text-cocoa md:mx-0">
                Escolha o procedimento, veja os horários livres e reserve online em poucos toques.
                {address ? <> Atendimento em <strong className="font-semibold text-ink">{address}</strong>.</> : null}
              </p>

              <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center md:justify-start">
                {settings.booking_enabled ? (
                  <Link href="/agendar" className="btn-rose w-full px-8 py-4 text-base sm:w-auto">
                    <CalendarHeart className="size-5" strokeWidth={1.8} /> Agendar horário
                  </Link>
                ) : wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-rose w-full px-8 py-4 text-base sm:w-auto">
                    <WhatsAppIcon className="size-5" /> Agendar pelo WhatsApp
                  </a>
                ) : null}
                {wa && settings.booking_enabled && (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-outline w-full py-3.5 sm:w-auto">
                    <WhatsAppIcon className="size-4" /> Tirar dúvidas
                  </a>
                )}
              </div>

              {(services.length > 0 || deposit) && (
                <ul className="mt-8 flex flex-wrap justify-center gap-2 text-sm md:justify-start">
                  {services.length > 0 && (
                    <li className="rounded-full bg-white px-4 py-2 font-medium text-cocoa shadow-card">
                      <span className="font-bold text-rose-deep">{services.length}</span> {services.length === 1 ? 'procedimento' : 'procedimentos'}
                    </li>
                  )}
                  {deposit && (
                    <li className="rounded-full bg-white px-4 py-2 font-medium text-cocoa shadow-card">
                      Sinal <span className="font-bold text-rose-deep">{formatBRL(deposit)}</span>, descontado do total
                    </li>
                  )}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* ---------------- SOBRE ---------------- */}
        {about && (
          <section id="sobre" className="bg-white">
            <div className={`mx-auto grid max-w-5xl items-center gap-12 px-6 section-y ${aboutImg ? 'md:grid-cols-[0.85fr_1.15fr]' : ''}`}>
              {aboutImg && (
                <Reveal className="mx-auto w-64 md:w-full md:max-w-sm">
                  <div className="relative aspect-[4/5] rotate-[-2deg] overflow-hidden rounded-[2.5rem] border-8 border-white shadow-soft">
                    <Image src={aboutImg} alt={`Foto de ${settings.business_name}`} fill sizes="(max-width:768px) 256px, 384px" className="object-cover" />
                  </div>
                </Reveal>
              )}
              <Reveal className={aboutImg ? '' : 'mx-auto max-w-2xl text-center'}>
                <p className="eyebrow">Seja muito bem-vinda</p>
                <h2 className="display mt-4 text-4xl md:text-5xl">Sobre mim</h2>
                <div className={`hairline mt-5 ${aboutImg ? '' : 'mx-auto'}`} />
                <div className="mt-7 space-y-4 text-[1.05rem] leading-relaxed whitespace-pre-line text-cocoa">{about}</div>
              </Reveal>
            </div>
          </section>
        )}

        {/* ---------------- SERVIÇOS ---------------- */}
        <section id="servicos" className="bg-white">
          <div className="mx-auto max-w-6xl px-6 section-y">
            <Reveal className="text-center">
              <p className="eyebrow">Procedimentos</p>
              <h2 className="display mt-4 text-4xl md:text-5xl">Serviços</h2>
              <div className="hairline mx-auto mt-5" />
            </Reveal>

            {services.length === 0 ? (
              <Reveal className="card mx-auto mt-12 max-w-lg px-6 py-10 text-center">
                <Sparkles className="mx-auto size-7 text-rose" strokeWidth={1.5} aria-hidden />
                <p className="display mt-4 text-2xl">Lista de procedimentos em atualização</p>
                <p className="mt-2 text-sm leading-relaxed text-cocoa">
                  Os valores e as durações estão sendo revisados para a agenda online.
                  {wa ? ' Enquanto isso, fale comigo para saber mais.' : ''}
                </p>
                {wa && (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-outline btn-sm mt-6">
                    <WhatsAppIcon className="size-4" /> Falar no WhatsApp
                  </a>
                )}
              </Reveal>
            ) : (
              <>
                <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {services.map((s, i) => (
                    <li key={s.id}>
                      <Reveal delay={Math.min(i, 5) * 60} className="h-full">
                        <article className="card group flex h-full flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-soft">
                          <div className="relative h-36 overflow-hidden bg-gradient-to-br from-nude via-blush to-rose">
                            {s.image_url ? (
                              <Image src={s.image_url} alt="" fill sizes="(max-width: 640px) 100vw, 380px" className="object-cover transition duration-700 group-hover:scale-105" />
                            ) : (
                              <Sparkles aria-hidden className="absolute right-6 bottom-5 size-14 text-white/70" strokeWidth={1.2} />
                            )}
                            <span aria-hidden className="absolute top-4 left-4 rounded-full bg-white/90 px-3 py-1 font-display text-sm font-bold text-rose-deep">
                              {String(i + 1).padStart(2, '0')}
                            </span>
                            <span className="absolute top-4 right-4 flex items-center gap-1 rounded-full bg-ink/75 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
                              <Clock aria-hidden className="size-3.5" /> {formatDuration(s.duration_minutes)}
                            </span>
                          </div>
                          <div className="flex flex-1 flex-col p-5">
                            <h3 className="display text-[1.35rem] leading-tight">{s.name}</h3>
                            {s.description && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-cocoa">{s.description}</p>}
                            <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                              <p>
                                <span className="block text-[0.65rem] font-semibold tracking-[0.14em] text-muted uppercase">Valor</span>
                                <span className="font-display text-2xl font-bold text-rose-deep">{formatBRL(s.price)}</span>
                              </p>
                              {settings.booking_enabled && (
                                <Link href={`/agendar?servico=${s.id}`} aria-label={`Agendar ${s.name}`} className="btn-primary btn-sm">
                                  Agendar <ArrowRight aria-hidden className="size-4 transition group-hover:translate-x-0.5" />
                                </Link>
                              )}
                            </div>
                          </div>
                        </article>
                      </Reveal>
                    </li>
                  ))}
                </ul>
                {deposit && (
                  <p className="mx-auto mt-8 flex max-w-2xl items-start gap-3 rounded-2xl bg-porcelain px-5 py-4 text-sm leading-relaxed text-cocoa">
                    <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-rose-deep" />
                    <span>
                      Para confirmar o horário é solicitado um sinal de <strong className="font-semibold text-ink">{formatBRL(deposit)}</strong>, descontado do valor do procedimento.
                      O pagamento é combinado diretamente com a profissional. O site não faz cobranças.
                    </span>
                  </p>
                )}
              </>
            )}
          </div>
        </section>

        {/* ---------------- COMO FUNCIONA ---------------- */}
        {canBook && (
          <section aria-labelledby="como-funciona" className="relative overflow-hidden bg-gradient-to-br from-rose-deep via-[#d81b60] to-hot text-white">
            <div aria-hidden className="absolute -top-20 -right-20 size-72 rounded-full bg-white/10" />
            <div aria-hidden className="absolute -bottom-24 -left-16 size-64 rounded-full bg-white/10" />
            <div className="relative mx-auto max-w-5xl px-6 py-16 md:py-20">
              <Reveal className="text-center">
                <p className="inline-flex rounded-full bg-white/15 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.16em] uppercase">Agendamento online</p>
                <h2 id="como-funciona" className="display mt-4 text-3xl md:text-4xl">Como funciona</h2>
              </Reveal>
              <ol className="mt-10 grid gap-4 md:grid-cols-3 md:gap-5">
                {[
                  { t: 'Escolha o procedimento', d: 'Veja o valor e a duração de cada um antes de seguir.' },
                  { t: 'Selecione dia e horário', d: 'Aparecem apenas os horários realmente livres na agenda.' },
                  {
                    t: settings.auto_confirm ? 'Pronto, horário confirmado' : 'Aguarde a confirmação',
                    d: settings.auto_confirm
                      ? 'Você recebe um link exclusivo para acompanhar o seu agendamento.'
                      : 'O horário fica reservado e a confirmação chega pelo WhatsApp informado.',
                  },
                ].map((s, i) => (
                  <li key={s.t}>
                    <Reveal delay={i * 90} className="h-full rounded-[1.75rem] bg-white/12 p-6 ring-1 ring-white/25 backdrop-blur-sm">
                      <span className="grid size-11 place-items-center rounded-full bg-white font-display text-lg font-bold text-rose-deep" aria-hidden>{i + 1}</span>
                      <p className="mt-4 text-lg font-semibold">{s.t}</p>
                      <p className="mt-1.5 text-sm leading-relaxed text-white/85">{s.d}</p>
                    </Reveal>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        )}

        {/* ---------------- TRABALHOS ---------------- */}
        {hasGallery && (
          <section id="trabalhos" className="bg-ivory">
            <div className="mx-auto max-w-6xl px-4 section-y md:px-6">
              <Reveal className="text-center">
                <p className="eyebrow">Portfólio</p>
                <h2 className="display mt-4 text-4xl md:text-5xl">Trabalhos</h2>
                <div className="hairline mx-auto mt-5" />
              </Reveal>
              {gallery.length > 0 ? (
                <ul className="mt-12 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
                  {gallery.map((g, i) => (
                    <li key={g.id} className={i === 0 && gallery.length >= 5 ? 'col-span-2 row-span-2 md:col-span-1 md:row-span-1 lg:col-span-2 lg:row-span-2' : ''}>
                      <Reveal delay={(i % 4) * 60} className="h-full">
                        <figure className="group relative h-full min-h-full overflow-hidden rounded-3xl bg-nude">
                          <div className={`relative ${i === 0 && gallery.length >= 5 ? 'aspect-square lg:aspect-auto lg:h-full' : 'aspect-[4/5]'}`}>
                            <Image src={g.image_url} alt={text(g.alt_text) ?? `Trabalho de unhas de ${settings.business_name}`} fill
                              sizes={i === 0 ? '(max-width: 768px) 100vw, 50vw' : '(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw'}
                              className="object-cover transition duration-700 group-hover:scale-[1.05]" />
                          </div>
                        </figure>
                      </Reveal>
                    </li>
                  ))}
                </ul>
              ) : (
                <Reveal className="mx-auto mt-10 max-w-md text-center">
                  <p className="text-cocoa">Os trabalhos mais recentes estão publicados no Instagram.</p>
                </Reveal>
              )}
              {ig && (
                <div className="mt-10 text-center">
                  <a href={ig} target="_blank" rel="noopener noreferrer" className="btn-rose">
                    <InstagramIcon className="size-4" /> {igHandle ? `Ver ${igHandle}` : 'Ver no Instagram'}
                  </a>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ---------------- REGRAS ---------------- */}
        {hasRules && (
          <section id="regras" className="bg-white">
            <div className="mx-auto max-w-5xl px-6 section-y">
              <Reveal className="text-center">
                <p className="eyebrow">Antes de agendar</p>
                <h2 className="display mt-4 text-4xl md:text-5xl">Regras do salão</h2>
                <div className="hairline mx-auto mt-5" />
                <p className="mx-auto mt-6 max-w-lg text-sm leading-relaxed text-cocoa">
                  Para que cada atendimento aconteça com tranquilidade, pontualidade e cuidado, leia com atenção.
                </p>
              </Reveal>
              {rules.length > 0 && (
                <ol className="mt-10 grid gap-4 md:grid-cols-2">
                  {rules.map((r, i) => (
                    <li key={`${r.number}-${i}`}>
                      <Reveal delay={Math.min(i, 5) * 50} className="flex h-full gap-4 rounded-3xl bg-porcelain/70 p-5 md:p-6">
                        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-hot to-rose-deep font-display text-base font-bold text-white tabular-nums">{r.number}</span>
                        <div className="min-w-0 text-[0.95rem] leading-relaxed text-cocoa">
                          {r.title && <p className="font-display text-lg font-semibold text-ink">{r.title}</p>}
                          <p className={`whitespace-pre-line ${r.title ? 'mt-1' : ''}`}>{r.body}</p>
                        </div>
                      </Reveal>
                    </li>
                  ))}
                </ol>
              )}
              {ruleNotes.length > 0 && (
                <Reveal className={`space-y-3 text-[0.95rem] leading-relaxed whitespace-pre-line text-cocoa ${rules.length ? 'mt-8 text-center font-display text-lg font-semibold text-rose-deep' : 'mt-10 rounded-3xl bg-porcelain/70 p-6'}`}>
                  {ruleNotes.map((n, i) => <p key={i}>{n}</p>)}
                </Reveal>
              )}
            </div>
          </section>
        )}

        {/* ---------------- CONTATO ---------------- */}
        {hasContact && (
          <section id="contato" className="bg-ivory">
            <div className={`mx-auto grid max-w-5xl gap-6 px-6 section-y ${hours.length > 0 ? 'md:grid-cols-2' : ''}`}>
              <Reveal className="card p-7 md:p-9">
                <p className="eyebrow">Onde e quando</p>
                <h2 className="display mt-4 text-4xl">Contato</h2>
                <div className="hairline mt-5" />
                {address && (
                  <div className="mt-8 flex gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-porcelain text-rose-deep"><MapPin aria-hidden className="size-5" strokeWidth={1.8} /></span>
                    <div>
                      <p className="font-semibold">{address}</p>
                      {addressDetails && <p className="mt-1 text-sm whitespace-pre-line text-cocoa">{addressDetails}</p>}
                      {maps && (
                        <a href={maps} target="_blank" rel="noopener noreferrer" className="link-quiet mt-2">
                          Abrir no mapa <ArrowRight aria-hidden className="size-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                )}
                {serviceInfo && <p className="mt-6 leading-relaxed whitespace-pre-line text-cocoa">{serviceInfo}</p>}
                {(wa || ig) && (
                  <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                    {wa && (
                      <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary">
                        <WhatsAppIcon className="size-4" /> WhatsApp
                      </a>
                    )}
                    {ig && (
                      <a href={ig} target="_blank" rel="noopener noreferrer" className="btn-outline">
                        <InstagramIcon className="size-4" /> {igHandle ?? 'Instagram'}
                      </a>
                    )}
                  </div>
                )}
              </Reveal>
              {hours.length > 0 && (
                <Reveal delay={120} className="rounded-xl2 bg-gradient-to-br from-porcelain to-nude p-7 md:p-9">
                  <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-rose-deep uppercase"><Clock aria-hidden className="size-4" /> Horários de atendimento</p>
                  <HoursTable hours={hours} />
                </Reveal>
              )}
            </div>
          </section>
        )}

        {/* ---------------- CHAMADA FINAL ---------------- */}
        {(settings.booking_enabled || wa) && (
          <section className="bg-ivory px-5 pb-20 md:pb-28">
            <div className="relative mx-auto max-w-5xl overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-hot via-[#e91e63] to-rose-deep px-6 py-16 text-center text-white shadow-soft md:py-20">
              <div aria-hidden className="absolute -bottom-24 -left-20 size-72 rounded-full bg-white/10" />
              <div aria-hidden className="absolute -top-14 right-6 size-40 rounded-full bg-white/10" />
              <div className="relative">
                <p className="inline-flex rounded-full bg-white/20 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.16em] uppercase">Seu momento ✨</p>
                <h2 className="display mt-4 text-4xl md:text-5xl">Reserve seu horário</h2>
                <p className="mx-auto mt-4 max-w-md text-white/90">
                  {settings.booking_enabled ? 'Escolha o procedimento, o dia e o horário em poucos toques.' : 'Fale comigo pelo WhatsApp para combinar seu horário.'}
                </p>
                {settings.booking_enabled ? (
                  <Link href="/agendar" className="btn-light mt-8 px-8 py-4 text-base shadow-soft">
                    <CalendarHeart className="size-5" strokeWidth={1.8} /> Agendar horário
                  </Link>
                ) : wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-light mt-8 px-8 py-4 text-base shadow-soft">
                    <WhatsAppIcon className="size-5" /> Falar no WhatsApp
                  </a>
                ) : null}
              </div>
            </div>
          </section>
        )}
      </main>

      <SiteFooter settings={settings} nav={nav} />
      {/* espaço para a barra fixa no celular */}
      <div className="h-20 bg-ink md:hidden" />
      <MobileBar whatsapp={wa} bookingEnabled={settings.booking_enabled} />
    </>
  );
}

function HoursTable({ hours }: { hours: BusinessHour[] }) {
  const byDay = new Map<number, string[]>();
  hours.forEach((h) => byDay.set(h.weekday, [...(byDay.get(h.weekday) ?? []), `${h.start_time.slice(0, 5)} – ${h.end_time.slice(0, 5)}`]));
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <dl className="mt-5 space-y-1.5 text-sm">
      {order.map((d) => (
        <div key={d} className={`flex justify-between gap-4 rounded-full px-4 py-2.5 ${byDay.has(d) ? 'bg-white' : 'bg-white/40'}`}>
          <dt className="text-cocoa">{WEEKDAYS[d]}</dt>
          <dd className={byDay.has(d) ? 'text-right font-semibold text-ink tabular-nums' : 'text-muted'}>{byDay.get(d)?.join(' · ') ?? 'Sem atendimento'}</dd>
        </div>
      ))}
    </dl>
  );
}

function MobileBar({ whatsapp, bookingEnabled }: { whatsapp: string | null; bookingEnabled: boolean }) {
  if (!bookingEnabled && !whatsapp) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
      <div className="flex gap-2">
        {bookingEnabled ? (
          <Link href="/agendar" className="btn-rose flex-1 py-3.5"><CalendarHeart className="size-4" strokeWidth={1.8} /> Agendar horário</Link>
        ) : (
          whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="btn-rose flex-1 py-3.5"><WhatsAppIcon className="size-4" /> Agendar pelo WhatsApp</a>
        )}
        {bookingEnabled && whatsapp && (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label="Conversar no WhatsApp"
            className="grid size-[3.1rem] place-items-center rounded-full border-2 border-rose/40 bg-white text-rose-deep">
            <WhatsAppIcon />
          </a>
        )}
      </div>
    </div>
  );
}
