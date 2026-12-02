import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, CalendarHeart, Clock, Grid3x3, Info, MapPin, Sparkles } from 'lucide-react';
import { isConfigured } from '@/lib/env';
import { getActiveServices, getBusinessHours, getGallery, getSettings } from '@/lib/public-data';
import { formatBRL, serviceDuration, WEEKDAYS, whatsappLink } from '@/lib/format';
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
  // Extras (Configurações): um por linha, "Nome: valor".
  const extras = (text(settings.extras) ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.indexOf(':');
    return i > 0 ? { name: l.slice(0, i).trim(), price: l.slice(i + 1).trim() } : { name: l, price: '' };
  });

  return (
    <>
      <SiteHeader settings={settings} nav={nav} />

      <main id="conteudo">
        {/* ---------------- ABERTURA ---------------- */}
        <section className="relative overflow-hidden bg-gradient-to-b from-porcelain via-ivory to-white">
          <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full bg-rose/30 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute top-1/2 -left-32 size-72 rounded-full bg-blush/60 blur-3xl" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 pt-10 pb-16 md:grid-cols-[1fr_1.05fr] md:gap-14 md:pt-16 md:pb-24">
            {/* imagem / cartão da marca */}
            <div className="animate-fade-in relative order-2 mx-auto w-full max-w-[21rem] md:order-1 md:max-w-md">
              <div className="relative aspect-[4/5] overflow-hidden rounded-t-[12rem] rounded-b-[1.5rem] bg-gradient-to-b from-porcelain via-nude/70 to-rose/80 shadow-soft ring-1 ring-gold/30">
                {hero ? (
                  <Image src={hero} alt={`Unhas feitas por ${settings.business_name}`} fill priority
                    sizes="(max-width: 768px) 88vw, 448px" className="object-cover" />
                ) : (
                  <div aria-hidden className="flex h-full flex-col items-center justify-center gap-4 text-white">
                    <div className="grid size-32 place-items-center rounded-full bg-white/20 ring-1 ring-white/50 backdrop-blur-sm">
                      <span className="font-script text-6xl">PB</span>
                    </div>
                    <span className="font-script text-5xl">{firstName}</span>
                    <span className="text-xs font-semibold tracking-[0.3em] uppercase opacity-90">nail designer</span>
                  </div>
                )}
              </div>
            </div>

            {/* texto */}
            <div className="animate-fade-up order-1 text-center md:order-2 md:text-left">
              <p className="eyebrow"><span aria-hidden className="hidden h-px w-8 bg-gold md:inline-block" /> {settings.business_name} · Nail designer</p>
              <h1 className="mt-6 font-display text-[3rem] leading-[1.02] font-medium text-ink sm:text-6xl md:text-[4.8rem]">
                {words.join(' ')}{words.length > 0 && ' '}
                <span className="font-display text-rose-deep italic">{lastWord}</span>
              </h1>
              <p className="mx-auto mt-6 max-w-md text-lg leading-relaxed text-cocoa md:mx-0">
                Escolha o procedimento, veja os horários livres e reserve online em poucos toques.
                {address ? <> Atendimento em <strong className="font-semibold text-ink">{address}</strong>.</> : null}
              </p>

              <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center md:justify-start">
                {settings.booking_enabled ? (
                  <Link href="/agendar" className="btn-rose w-full px-8 py-4 sm:w-auto">
                    <CalendarHeart className="size-5" strokeWidth={1.8} /> Agendar horário
                  </Link>
                ) : wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-rose w-full px-8 py-4 sm:w-auto">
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
                    <li className="rounded-full border border-line bg-white/70 px-4 py-2 text-cocoa">
                      <span className="font-bold text-rose-deep">{services.length}</span> {services.length === 1 ? 'procedimento' : 'procedimentos'}
                    </li>
                  )}
                  {deposit && (
                    <li className="rounded-full border border-line bg-white/70 px-4 py-2 text-cocoa">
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
                          <div className="relative aspect-[4/3] overflow-hidden bg-gradient-to-br from-nude via-blush to-rose">
                            {s.image_url ? (
                              <Image src={s.image_url} alt="" fill sizes="(max-width: 640px) 100vw, 380px" className="object-cover transition duration-700 group-hover:scale-105" />
                            ) : (
                              <Sparkles aria-hidden className="absolute right-6 bottom-5 size-14 text-white/70" strokeWidth={1.2} />
                            )}
                            <span aria-hidden className="absolute top-4 left-4 rounded-full bg-white/90 px-3 py-1 font-display text-sm font-medium text-rose-deep italic">
                              {String(i + 1).padStart(2, '0')}
                            </span>
                            <span className="absolute top-4 right-4 flex items-center gap-1 rounded-full bg-ink/75 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
                              <Clock aria-hidden className="size-3.5" /> {serviceDuration(s)}
                            </span>
                          </div>
                          <div className="flex flex-1 flex-col p-5">
                            <h3 className="display text-[1.35rem] leading-tight">{s.name}</h3>
                            {s.description && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-cocoa">{s.description}</p>}
                            <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                              <p>
                                <span className="block text-[0.65rem] font-semibold tracking-[0.14em] text-muted uppercase">Valor</span>
                                <span className="font-display text-2xl font-medium text-ink">{formatBRL(s.price)}</span>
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
                {extras.length > 0 && (
                  <Reveal className="mx-auto mt-10 max-w-2xl">
                    <div className="card px-6 py-6 md:px-8">
                      <h3 className="display text-center text-2xl">Extras</h3>
                      <div className="hairline mx-auto mt-3 w-12" />
                      <ul className="mt-5 divide-y divide-line/70">
                        {extras.map((x) => (
                          <li key={x.name} className="flex items-baseline gap-3 py-3">
                            <span className="text-ink">{x.name}</span>
                            {x.price && (
                              <>
                                <span aria-hidden className="mb-1 min-w-6 flex-1 border-b border-dotted border-gold/60" />
                                <span className="font-display text-lg whitespace-nowrap text-ink">{x.price}</span>
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </Reveal>
                )}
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
          <section aria-labelledby="como-funciona" className="relative overflow-hidden bg-ink text-white">
            <div aria-hidden className="absolute -top-24 -right-24 size-72 rounded-full border border-rose/25" />
            <div aria-hidden className="absolute -bottom-28 -left-20 size-64 rounded-full border border-rose/20" />
            <div className="relative mx-auto max-w-5xl px-6 py-16 md:py-20">
              <Reveal className="text-center">
                <p className="text-[0.7rem] font-medium tracking-[0.32em] text-rose uppercase">Agendamento online</p>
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
                    <Reveal delay={i * 90} className="h-full rounded-xl2 bg-white/[0.04] p-6 ring-1 ring-rose/30">
                      <span className="grid size-11 place-items-center rounded-full border border-rose font-display text-lg text-rose italic" aria-hidden>{i + 1}</span>
                      <p className="mt-4 font-display text-xl">{s.t}</p>
                      <p className="mt-1.5 text-sm leading-relaxed text-white/75">{s.d}</p>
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
              {ig ? (
                <InstagramShowcase
                  url={ig}
                  handle={igHandle}
                  name={settings.business_name}
                  avatar={aboutImg ?? hero}
                  tagline={tagline}
                  address={address}
                  highlights={services.filter((sv) => sv.image_url).slice(0, 6).map((sv) => ({ label: sv.name, image: sv.image_url as string }))}
                  posts={(gallery.length > 0
                    ? gallery.map((g) => ({ image: g.image_url, alt: text(g.alt_text) ?? `Trabalho de unhas de ${settings.business_name}` }))
                    : services.filter((sv) => sv.image_url).map((sv) => ({ image: sv.image_url as string, alt: `${sv.name} feito por ${settings.business_name}` }))
                  ).slice(0, 9)}
                />
              ) : gallery.length > 0 ? (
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
                  <p className="text-cocoa">Os trabalhos mais recentes serão publicados aqui em breve.</p>
                </Reveal>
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
                        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full border border-gold bg-white font-display text-base text-rose-deep italic tabular-nums">{r.number}</span>
                        <div className="min-w-0 text-[0.95rem] leading-relaxed text-cocoa">
                          {r.title && <p className="font-display text-lg text-ink">{r.title}</p>}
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
            <div className={`mx-auto grid max-w-5xl gap-6 px-4 section-y sm:px-6 [&>*]:min-w-0 ${hours.length > 0 ? 'md:grid-cols-2' : ''}`}>
              <Reveal className="card p-6 md:p-9">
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
                      <a href={ig} target="_blank" rel="noopener noreferrer" className="btn-outline tracking-normal normal-case">
                        <InstagramIcon className="size-4 shrink-0" /> <span className="min-w-0 break-all">{igHandle ?? 'Instagram'}</span>
                      </a>
                    )}
                  </div>
                )}
              </Reveal>
              {hours.length > 0 && (
                <Reveal delay={120} className="rounded-xl2 bg-gradient-to-br from-porcelain to-nude p-5 sm:p-7 md:p-9">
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
            <div className="relative mx-auto max-w-5xl overflow-hidden rounded-xl2 bg-ink px-6 py-16 text-center text-white shadow-soft ring-1 ring-gold/40 md:py-20">
              <div aria-hidden className="absolute -bottom-24 -left-20 size-72 rounded-full border border-rose/25" />
              <div aria-hidden className="absolute -top-14 right-6 size-40 rounded-full border border-rose/20" />
              <div className="relative">
                <p className="text-[0.7rem] font-medium tracking-[0.32em] text-rose uppercase">Seu momento</p>
                <h2 className="display mt-4 text-4xl md:text-5xl">Reserve seu horário</h2>
                <p className="mx-auto mt-4 max-w-md text-white/75">
                  {settings.booking_enabled ? 'Escolha o procedimento, o dia e o horário em poucos toques.' : 'Fale comigo pelo WhatsApp para combinar seu horário.'}
                </p>
                {settings.booking_enabled ? (
                  <Link href="/agendar" className="btn-primary mt-8 px-8 py-4">
                    <CalendarHeart className="size-5" strokeWidth={1.8} /> Agendar horário
                  </Link>
                ) : wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary mt-8 px-8 py-4">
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
        <div key={d} className={`flex justify-between gap-2 rounded-full px-4 py-2.5 sm:gap-4 ${byDay.has(d) ? 'bg-white' : 'bg-white/40'}`}>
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
          <Link href="/agendar" className="btn-rose min-w-0 flex-1 px-4 py-3.5"><CalendarHeart className="size-4" strokeWidth={1.8} /> Agendar horário</Link>
        ) : (
          whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="btn-rose min-w-0 flex-1 px-4 py-3.5"><WhatsAppIcon className="size-4" /> Agendar pelo WhatsApp</a>
        )}
        {bookingEnabled && whatsapp && (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label="Conversar no WhatsApp"
            className="grid size-[3.1rem] shrink-0 place-items-center rounded-full border-2 border-rose/40 bg-white text-rose-deep">
            <WhatsAppIcon />
          </a>
        )}
      </div>
    </div>
  );
}

type IgItem = { image: string; alt: string };

/** Vitrine no estilo de um perfil do Instagram, no visual do site. Tudo leva ao perfil real. */
function InstagramShowcase({ url, handle, name, avatar, tagline, address, highlights, posts }: {
  url: string; handle: string | null; name: string; avatar: string | null; tagline: string | null; address: string | null;
  highlights: { label: string; image: string }[]; posts: IgItem[];
}) {
  const tiles = posts.length >= 3 ? posts.slice(0, posts.length - (posts.length % 3)) : posts;
  const fill = Math.max(0, 3 - tiles.length);
  const ext = { href: url, target: '_blank', rel: 'noopener noreferrer' } as const;
  return (
    <Reveal className="mx-auto mt-12 max-w-3xl">
      <div className="card overflow-hidden ring-1 ring-gold/25">
        {/* cabeçalho do perfil */}
        <div className="flex flex-col items-center gap-6 px-6 pt-8 pb-6 text-center sm:flex-row sm:items-start sm:gap-8 sm:px-10 sm:text-left">
          <a {...ext} aria-label={`Abrir o Instagram ${handle ?? ''}`} className="shrink-0 rounded-full bg-gradient-to-tr from-gold via-rose to-rosegold p-[3px] transition hover:scale-[1.03]">
            <span className="block rounded-full bg-white p-[3px]">
              <span className="relative block size-24 overflow-hidden rounded-full bg-porcelain sm:size-32">
                {avatar ? <Image src={avatar} alt={`Foto de ${name}`} fill sizes="128px" className="object-cover" />
                  : <span className="grid h-full place-items-center font-script text-4xl text-rose-deep">{initialsOf(name)}</span>}
              </span>
            </span>
          </a>
          <div className="min-w-0 flex-1">
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:flex-wrap">
              <a {...ext} className="flex items-center gap-2 text-lg font-medium text-ink hover:text-rose-deep">
                <InstagramIcon className="size-5" /> {handle ?? 'Instagram'}
              </a>
              <a {...ext} className="btn-primary btn-sm">Seguir no Instagram</a>
            </div>
            <p className="mt-4 font-display text-lg text-ink">{name}</p>
            <div className="mt-1 space-y-0.5 text-sm leading-relaxed text-cocoa">
              {tagline && <p>{tagline} ✨</p>}
              <p>Nail designer · alongamento, manicure e pedicure</p>
              {address && <p className="flex items-center justify-center gap-1 sm:justify-start"><MapPin aria-hidden className="size-3.5 text-rose" /> {address}</p>}
            </div>
          </div>
        </div>

        {/* destaques */}
        {highlights.length > 0 && (
          <ul className="flex gap-5 overflow-x-auto px-6 pb-6 [scrollbar-width:none] sm:px-10 [&::-webkit-scrollbar]:hidden">
            {highlights.map((h) => (
              <li key={h.label} className="w-[4.6rem] shrink-0 text-center">
                <a {...ext} className="group block">
                  <span className="block rounded-full p-[2px] ring-1 ring-gold/50 transition group-hover:ring-gold">
                    <span className="relative block aspect-square overflow-hidden rounded-full bg-porcelain">
                      <Image src={h.image} alt="" fill sizes="72px" className="object-cover" />
                    </span>
                  </span>
                  <span className="mt-1.5 block truncate text-[0.7rem] text-cocoa">{h.label}</span>
                </a>
              </li>
            ))}
          </ul>
        )}

        {/* aba de publicações */}
        <div className="flex justify-center border-t border-line/70">
          <span className="-mt-px flex items-center gap-1.5 border-t border-ink px-4 pt-3 pb-2 text-[0.65rem] font-medium tracking-[0.2em] text-ink uppercase">
            <Grid3x3 aria-hidden className="size-3.5" /> Publicações
          </span>
        </div>
        <ul className="grid grid-cols-3 gap-0.5 bg-white">
          {tiles.map((p, i) => (
            <li key={i}>
              <a {...ext} aria-label="Ver no Instagram" className="group relative block aspect-square overflow-hidden bg-porcelain">
                <Image src={p.image} alt={p.alt} fill sizes="(max-width: 768px) 33vw, 256px" className="object-cover transition duration-700 group-hover:scale-105" />
                <span aria-hidden className="absolute inset-0 grid place-items-center bg-ink/0 text-white opacity-0 transition group-hover:bg-ink/35 group-hover:opacity-100">
                  <InstagramIcon className="size-6" />
                </span>
              </a>
            </li>
          ))}
          {Array.from({ length: fill }).map((_, i) => (
            <li key={`vazio-${i}`} aria-hidden className="relative aspect-square bg-gradient-to-br from-porcelain via-nude/60 to-rose/60">
              <Sparkles className="absolute inset-0 m-auto size-8 text-white/80" strokeWidth={1.2} />
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-10 text-center">
        <p className="mx-auto max-w-xl font-display text-2xl leading-snug text-ink md:text-[1.7rem]">
          Inspire-se com os trabalhos mais recentes <span className="text-rose-deep italic">e venha se encantar</span>
        </p>
        <p className="mx-auto mt-3 max-w-lg text-cocoa">
          No Instagram tem novidades toda semana: alongamentos, esmaltações e decorações feitas com carinho. Siga e acompanhe!
        </p>
        <a {...ext} className="btn-rose mt-7">
          <InstagramIcon className="size-4" /> {handle ? `Visitar ${handle}` : 'Visitar o Instagram'}
        </a>
      </div>
    </Reveal>
  );
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
