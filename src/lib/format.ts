// Formatação e datas — sempre no fuso de São Paulo.
export const TZ = 'America/Sao_Paulo';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const formatBRL = (v: number | string | null | undefined) => brl.format(Number(v ?? 0));

export function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

/** Duração mostrada à cliente: o texto cadastrado (ex.: "2h30 a 3h") ou a duração da agenda. */
export function serviceDuration(s: { duration_minutes: number; duration_label?: string | null }) {
  const label = (s.duration_label ?? '').trim();
  return label || formatDuration(s.duration_minutes);
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, ...opts });
const fTime = fmt({ hour: '2-digit', minute: '2-digit' });
const fLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const fLongYear = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fShort = fmt({ day: '2-digit', month: '2-digit', year: 'numeric' });
const fShortNoYear = fmt({ day: '2-digit', month: '2-digit' });
const fDateTime = fmt({ day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const fIsoDate = new Intl.DateTimeFormat('en-CA', { timeZone: TZ });

export const formatTime = (iso: string | Date) => fTime.format(new Date(iso));
export const formatDateLong = (iso: string | Date) => fLong.format(new Date(iso));
export const formatDateLongYear = (iso: string | Date) => fLongYear.format(new Date(iso));
export const formatDateShort = (iso: string | Date) => fShort.format(new Date(iso));
export const formatDayMonth = (iso: string | Date) => fShortNoYear.format(new Date(iso));
export const formatDateTime = (iso: string | Date) => fDateTime.format(new Date(iso));

/** yyyy-mm-dd do instante informado, no calendário de São Paulo. */
export const spDate = (d: Date | string = new Date()) => fIsoDate.format(new Date(d));

/** Formata uma data "yyyy-mm-dd" (sem fuso) por extenso. */
export function formatPlainDate(date: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) {
  const [y, m, d] = date.split('-').map(Number);
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', ...opts }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

/** Soma dias a "yyyy-mm-dd". */
export function addDays(date: string, days: number) {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days, 12));
  return t.toISOString().slice(0, 10);
}

/** Dia da semana (0 = domingo) de "yyyy-mm-dd". */
export function weekdayOf(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
}

/** Converte data + hora de São Paulo para um instante ISO (considera o deslocamento real do fuso). */
export function spToISO(date: string, time: string) {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const offset = tzOffsetMinutes(new Date(guess));
  return new Date(guess - offset * 60000).toISOString();
}

function tzOffsetMinutes(at: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUTC = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
  return Math.round((asUTC - at.getTime()) / 60000);
}

export const WEEKDAYS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
export const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** "40,50" | "R$ 1.234,56" | "40.5" → número com 2 casas, ou null. */
export function parseMoney(input: string | null | undefined): number | null {
  if (input == null) return null;
  let s = String(input).replace(/[R$\s]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100) / 100;
}

/** Só dígitos, sem DDI 55; null se não for um celular/fixo brasileiro válido. */
export function normalizePhone(input: string | null | undefined): string | null {
  let d = String(input ?? '').replace(/\D/g, '');
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
  return d.length === 10 || d.length === 11 ? d : null;
}

export function formatPhone(digits: string | null | undefined) {
  const d = String(digits ?? '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}

/** Máscara progressiva para o campo de telefone. */
export function maskPhone(v: string) {
  const d = v.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Mensagem pronta para responder a uma solicitação ainda não confirmada (enviada pela profissional). */
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function pendingRequestMessage(p: {
  firstName: string; serviceName: string; startsAt: string; code: string; deposit?: string | number | null;
}) {
  const deposit = p.deposit != null && Number(p.deposit) > 0 ? formatBRL(p.deposit) : null;
  return [
    `Oi, ${p.firstName}! 💅✨`,
    'Que alegria receber o seu pedido!',
    '',
    'Já anotei tudo por aqui:',
    `💖 ${p.serviceName}`,
    `🗓️ ${capitalize(formatDateLong(p.startsAt))}`,
    `⏰ ${formatTime(p.startsAt)}`,
    `Código: ${p.code}`,
    '',
    ...(deposit
      ? [`Para garantir o seu horário, o sinal é de ${deposit} (descontado do valor do procedimento). Assim que eu receber, confirmo tudo, tá? 🤍`]
      : ['Daqui a pouquinho eu confirmo o seu horário, tá? 🤍']),
  ].join('\n');
}

/** Mensagem de confirmação (enviada pela profissional depois de confirmar no painel). */
export function confirmedMessage(p: {
  firstName: string; serviceName: string; startsAt: string; code: string; address?: string | null; link?: string | null;
}) {
  return [
    `Oi, ${p.firstName}! 🤍`,
    'Seu horário está confirmadíssimo! ✨',
    '',
    `💅 ${p.serviceName}`,
    `🗓️ ${capitalize(formatDateLong(p.startsAt))}`,
    `⏰ ${formatTime(p.startsAt)}`,
    `Código: ${p.code}`,
    ...(p.address ? [`📍 ${p.address}`] : []),
    ...(p.link ? ['', `Se precisar acompanhar, remarcar ou cancelar, é só acessar: ${p.link}`] : []),
    '',
    'Mal posso esperar pra deixar suas unhas lindas! Até lá 💕',
  ].join('\n');
}

/**
 * Link para abrir uma conversa no WhatsApp, com mensagem opcional.
 * Usa api.whatsapp.com/send direto: o atalho wa.me redireciona e, nesse caminho,
 * os emojis da mensagem chegam quebrados ("�"), principalmente no WhatsApp do computador.
 */
export function whatsappLink(number: string | null | undefined, text?: string) {
  const phone = (number ?? '').replace(/D/g, '');
  if (!phone) return null;
  const q = text ? `&text=${encodeURIComponent(text)}` : '';
  return `https://api.whatsapp.com/send?phone=${phone}${q}`;
}

export const STATUS_LABEL: Record<string, string> = {
  pending: 'Aguardando confirmação',
  confirmed: 'Confirmado',
  completed: 'Concluído',
  cancelled: 'Cancelado',
  no_show: 'Não compareceu',
};
export const PAYMENT_LABEL: Record<string, string> = {
  pending: 'Pagamento pendente',
  partial: 'Pagamento parcial',
  paid: 'Quitado',
};
export const METHOD_LABEL: Record<string, string> = {
  pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão', outro: 'Outro',
};
