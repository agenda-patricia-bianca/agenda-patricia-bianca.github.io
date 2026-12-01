import 'server-only';
import { formatDateLongYear, formatPhone, formatTime } from './format';

/**
 * Envio automático pela API oficial do WhatsApp (WhatsApp Cloud API, Meta).
 * Só envia MODELOS aprovados na Meta (exigência para mensagens iniciadas pela empresa).
 * Tudo é opcional: sem WHATSAPP_TOKEN e WHATSAPP_PHONE_NUMBER_ID, nada é enviado.
 * Nunca lança erro — devolve true/false para quem chamou decidir o que mostrar.
 *
 * Modelos esperados (categoria "Utilidade", idioma pt_BR) — textos sugeridos no README:
 *   nova_solicitacao        {{1}} cliente · {{2}} procedimento · {{3}} data e hora · {{4}} WhatsApp da cliente · {{5}} código · {{6}} link do painel
 *   agendamento_confirmado  {{1}} nome · {{2}} procedimento · {{3}} data e hora · {{4}} código · {{5}} link do agendamento
 */

function config() {
  const token = process.env.WHATSAPP_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneId) return null;
  return {
    token,
    phoneId,
    version: process.env.WHATSAPP_API_VERSION?.trim() || 'v21.0',
    lang: process.env.WHATSAPP_TEMPLATE_LANG?.trim() || 'pt_BR',
    owner: (process.env.WHATSAPP_OWNER_NUMBER ?? '').replace(/\D/g, ''),
    tplNew: process.env.WHATSAPP_TEMPLATE_NEW_BOOKING?.trim() || 'nova_solicitacao',
    tplConfirmed: process.env.WHATSAPP_TEMPLATE_CONFIRMED?.trim() || 'agendamento_confirmado',
    site: (process.env.SITE_URL ?? '').replace(/\/+$/, ''),
  };
}

export const whatsappAutoEnabled = () => config() !== null;

/** Parâmetros de modelo não aceitam quebras de linha, tabulações nem mais de 4 espaços seguidos. */
const clean = (s: string) => (s.replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim() || '-').slice(0, 900);

/** Número brasileiro só com dígitos → formato internacional (55 + DDD + número). */
const toE164 = (digits: string) => {
  const d = digits.replace(/\D/g, '');
  return d.startsWith('55') && d.length >= 12 ? d : `55${d}`;
};

async function sendTemplate(to: string, template: string, params: string[]) {
  const cfg = config();
  if (!cfg || !to) return false;
  try {
    const res = await fetch(`https://graph.facebook.com/${cfg.version}/${cfg.phoneId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: {
          name: template,
          language: { code: cfg.lang },
          components: [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: clean(p) })) }],
        },
      }),
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });
    if (!res.ok) {
      // Só o código do erro da Meta (sem dados da cliente) para diagnóstico.
      const body = (await res.json().catch(() => null)) as { error?: { code?: number; message?: string } } | null;
      console.error(`[whatsapp] modelo "${template}" não enviado: HTTP ${res.status} código ${body?.error?.code ?? '?'}`);
      return false;
    }
    return true;
  } catch {
    console.error(`[whatsapp] modelo "${template}" não enviado: falha de rede`);
    return false;
  }
}

/** Aviso para a proprietária: nova solicitação recebida pelo site. */
export async function whatsappNewBookingToOwner(b: {
  name: string; phone: string; serviceName: string; startsAt: string; code: string;
}) {
  const cfg = config();
  if (!cfg?.owner) return false;
  const when = `${formatDateLongYear(b.startsAt)} às ${formatTime(b.startsAt)}`;
  return sendTemplate(toE164(cfg.owner), cfg.tplNew, [
    b.name, b.serviceName, when, formatPhone(b.phone), b.code, cfg.site ? `${cfg.site}/admin` : '-',
  ]);
}

/** Aviso para a cliente: agendamento confirmado. */
export async function whatsappConfirmedToClient(b: {
  firstName: string; phone: string | null; serviceName: string; startsAt: string; code: string; token: string | null;
}) {
  const cfg = config();
  if (!cfg || !b.phone) return false;
  const when = `${formatDateLongYear(b.startsAt)} às ${formatTime(b.startsAt)}`;
  const link = cfg.site && b.token ? `${cfg.site}/agendamento/${b.token}` : '-';
  return sendTemplate(toE164(b.phone), cfg.tplConfirmed, [b.firstName, b.serviceName, when, b.code, link]);
}
