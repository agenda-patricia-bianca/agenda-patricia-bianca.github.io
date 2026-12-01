import 'server-only';
import { confirmedMessage, formatBRL, formatDateLongYear, formatDayMonth, formatPhone, formatTime, pendingRequestMessage, serviceDuration, whatsappLink } from './format';

/**
 * Avisos por e-mail para a proprietária (via API do Resend, sem dependências).
 * Tudo é opcional: sem RESEND_API_KEY ou NOTIFY_EMAIL, nada é enviado.
 * Nunca lança erro — um aviso que falha não pode atrapalhar o agendamento.
 */

type NewBooking = {
  code: string;
  name: string;
  phone: string; // só dígitos, com DDD
  notes: string | null;
  startsAt: string;
  autoConfirmed: boolean;
  service: { name: string; price: string; duration_minutes: number; duration_label?: string | null } | null;
  /** Valor do sinal (configurações), incluído na mensagem pronta do WhatsApp. */
  deposit?: string | null;
  /** Sinal a pagar pelo Pix (quando a chave Pix está cadastrada). */
  pixDeposit?: string | null;
};

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function config() {
  const key = process.env.RESEND_API_KEY?.trim();
  const to = process.env.NOTIFY_EMAIL?.trim();
  if (!key || !to) return null;
  const from = process.env.NOTIFY_FROM?.trim() || 'Agenda Patrícia Bianca <onboarding@resend.dev>';
  const site = (process.env.SITE_URL ?? '').replace(/\/+$/, '');
  return { key, to: to.split(',').map((s) => s.trim()).filter(Boolean), from, site };
}

async function send(subject: string, html: string, text: string) {
  const cfg = config();
  if (!cfg) return;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: cfg.from, to: cfg.to, subject, html, text }),
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });
    if (!res.ok) console.error(`[aviso] e-mail não enviado (HTTP ${res.status})`);
  } catch {
    console.error('[aviso] e-mail não enviado (falha de rede)');
  }
}

export async function notifyNewBooking(b: NewBooking) {
  const cfg = config();
  if (!cfg) return;
  const when = `${formatDateLongYear(b.startsAt)} às ${formatTime(b.startsAt)}`;
  const phone = formatPhone(b.phone);
  // WhatsApp da cliente já com a mensagem pronta (a profissional pode editar antes de enviar).
  const msg = { firstName: b.name.split(' ')[0], serviceName: b.service?.name ?? 'atendimento', startsAt: b.startsAt, code: b.code };
  const waText = b.autoConfirmed ? confirmedMessage(msg) : pendingRequestMessage({ ...msg, deposit: b.deposit });
  const wa = whatsappLink(`55${b.phone}`, waText) ?? `https://api.whatsapp.com/send?phone=55${b.phone}`;
  const panel = cfg.site ? `${cfg.site}/admin` : '';
  const status = b.pixDeposit
    ? `A cliente vai pagar o sinal de ${formatBRL(b.pixDeposit)} pelo Pix. Você recebe outro e-mail quando ela avisar que pagou.`
    : b.autoConfirmed ? 'Agendamento confirmado automaticamente' : 'Aguardando a sua confirmação';
  const svc = b.service;

  const rows: [string, string][] = [
    ['Cliente', b.name],
    ['WhatsApp', phone],
    ['Procedimento', svc?.name ?? '—'],
    ['Quando', when],
    ...(svc ? ([['Duração', serviceDuration(svc)], ['Valor', formatBRL(svc.price)]] as [string, string][]) : []),
    ['Código', b.code],
    ...(b.notes ? ([['Observação', b.notes]] as [string, string][]) : []),
  ];

  const subject = `Novo agendamento: ${b.name} · ${formatDayMonth(b.startsAt)} às ${formatTime(b.startsAt)}`;
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#FCF2EA;font-family:Arial,Helvetica,sans-serif;color:#171313">
<div style="max-width:520px;margin:0 auto;padding:28px 20px">
  <p style="margin:0;font-size:12px;letter-spacing:3px;text-transform:uppercase;color:#80602B">Patrícia Bianca · Agenda</p>
  <h1 style="margin:10px 0 4px;font-size:22px;font-weight:normal">Nova solicitação de horário</h1>
  <p style="margin:0 0 18px;color:#80602B;font-size:14px">${esc(status)}</p>
  <table style="width:100%;border-collapse:collapse;background:#FEFDFC;border:1px solid #DACABE;border-radius:12px">
    ${rows.map(([k, v]) => `<tr><td style="padding:10px 14px;border-bottom:1px solid #F4E6D6;color:#7D5F4E;font-size:13px;width:120px;vertical-align:top">${esc(k)}</td><td style="padding:10px 14px;border-bottom:1px solid #F4E6D6;font-size:14px;white-space:pre-line">${esc(v)}</td></tr>`).join('')}
  </table>
  <p style="margin:22px 0 0">
    ${panel ? `<a href="${esc(panel)}" style="display:inline-block;background:#B58A3A;color:#171313;text-decoration:none;padding:12px 20px;border-radius:999px;font-size:14px">${b.autoConfirmed ? 'Ver no painel' : 'Abrir o painel para confirmar'}</a>` : ''}
    <a href="${esc(wa)}" style="display:inline-block;margin-left:8px;color:#80602B;font-size:14px">Responder a cliente no WhatsApp</a>
  </p>
  <p style="margin:24px 0 0;font-size:12px;color:#7D5F4E">Aviso automático do site de agendamento. Os dados da cliente são confidenciais.</p>
</div></body></html>`;
  const text = [
    `Nova solicitação de horário — ${status}`, '',
    ...rows.map(([k, v]) => `${k}: ${v}`), '',
    ...(panel ? [`Painel: ${panel}`] : []),
    `WhatsApp: ${wa}`,
  ].join('\n');

  await send(subject, html, text);
}

type PixReported = {
  id: string; code: string; name: string; phone: string | null; serviceName: string;
  startsAt: string; amount: string; again: boolean;
};

/** Cliente tocou em "Já fiz o Pix": a profissional confere no banco e responde no painel. */
export async function notifyPixReported(p: PixReported) {
  const cfg = config();
  if (!cfg) return;
  const when = `${formatDateLongYear(p.startsAt)} às ${formatTime(p.startsAt)}`;
  const link = cfg.site ? `${cfg.site}/admin/agendamentos/${p.id}#pix` : '';
  const rows: [string, string][] = [
    ['Cliente', p.name],
    ...(p.phone ? ([['WhatsApp', formatPhone(p.phone)]] as [string, string][]) : []),
    ['Sinal', formatBRL(p.amount)],
    ['Procedimento', p.serviceName],
    ['Quando', when],
    ['Código', p.code],
  ];
  const subject = `Pix do sinal enviado: ${p.name} · ${formatBRL(p.amount)}`;
  const intro = p.again
    ? 'A cliente avisou de novo que fez o Pix (antes ele não tinha sido localizado). Confira no app do banco.'
    : 'A cliente avisou que fez o Pix do sinal. Confira no app do banco se o valor caiu.';
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#FCF2EA;font-family:Arial,Helvetica,sans-serif;color:#171313">
<div style="max-width:520px;margin:0 auto;padding:28px 20px">
  <p style="margin:0;font-size:12px;letter-spacing:3px;text-transform:uppercase;color:#80602B">Patrícia Bianca · Agenda</p>
  <h1 style="margin:10px 0 4px;font-size:22px;font-weight:normal">Pix do sinal: confira se caiu</h1>
  <p style="margin:0 0 18px;color:#80602B;font-size:14px">${esc(intro)}</p>
  <table style="width:100%;border-collapse:collapse;background:#FEFDFC;border:1px solid #DACABE;border-radius:12px">
    ${rows.map(([k, v]) => `<tr><td style="padding:10px 14px;border-bottom:1px solid #F4E6D6;color:#7D5F4E;font-size:13px;width:120px;vertical-align:top">${esc(k)}</td><td style="padding:10px 14px;border-bottom:1px solid #F4E6D6;font-size:14px">${esc(v)}</td></tr>`).join('')}
  </table>
  ${link ? `<p style="margin:22px 0 0"><a href="${esc(link)}" style="display:inline-block;background:#B58A3A;color:#171313;text-decoration:none;padding:12px 20px;border-radius:999px;font-size:14px">Abrir e responder: caiu ou não caiu</a></p>` : ''}
  <p style="margin:16px 0 0;font-size:13px;color:#7D5F4E">Se caiu, o pagamento é registrado e o horário fica confirmado. Se não caiu, o horário continua pendente e a cliente vê o aviso no link dela.</p>
  <p style="margin:24px 0 0;font-size:12px;color:#7D5F4E">Aviso automático do site de agendamento. Os dados da cliente são confidenciais.</p>
</div></body></html>`;
  const text = [`Pix do sinal: confira se caiu`, intro, '', ...rows.map(([k, v]) => `${k}: ${v}`), '', ...(link ? [`Responder: ${link}`] : [])].join('\n');
  await send(subject, html, text);
}
