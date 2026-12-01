/**
 * Pix "copia e cola" estático (padrão EMV do Banco Central), sem API e sem cobrança automática:
 * o código só preenche chave, valor e identificação no app do banco da cliente.
 */

export type PixKeyType = 'cpf' | 'cnpj' | 'telefone' | 'email' | 'aleatoria';

export const PIX_KEY_LABEL: Record<PixKeyType, string> = {
  cpf: 'CPF', cnpj: 'CNPJ', telefone: 'Telefone', email: 'E-mail', aleatoria: 'Chave aleatória',
};

/** Chave no formato exigido pelo Pix; null se não for válida para o tipo. */
export function normalizePixKey(type: PixKeyType, raw: string): string | null {
  const v = raw.trim();
  const digits = v.replace(/\D/g, '');
  switch (type) {
    case 'cpf': return digits.length === 11 ? digits : null;
    case 'cnpj': return digits.length === 14 ? digits : null;
    case 'telefone': {
      const d = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
      return d.length === 10 || d.length === 11 ? `+55${d}` : null;
    }
    case 'email': {
      const e = v.toLowerCase();
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 77 ? e : null;
    }
    case 'aleatoria': {
      const k = v.toLowerCase();
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(k) ? k : null;
    }
  }
}

/** Chave como a cliente lê (com pontuação). */
export function displayPixKey(type: PixKeyType, key: string): string {
  if (type === 'cpf') return key.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  if (type === 'cnpj') return key.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  if (type === 'telefone') return key.replace(/^\+55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
  return key;
}

/** Remove acentos e símbolos (o padrão aceita só ASCII simples) e corta no tamanho máximo. */
function plain(s: string, max: number) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ').trim().toUpperCase().slice(0, max).trim();
}

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`;

function crc16(payload: string) {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Código "copia e cola"; null se faltar algum dado obrigatório. */
export function pixPayload(o: { key: string; holder: string; city: string; amount: number; txid: string }): string | null {
  const name = plain(o.holder, 25);
  const city = plain(o.city, 15);
  const txid = o.txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
  if (!o.key || !name || !city || !(o.amount > 0)) return null;
  const body =
    field('00', '01') +
    field('26', field('00', 'br.gov.bcb.pix') + field('01', o.key)) +
    field('52', '0000') +
    field('53', '986') +
    field('54', o.amount.toFixed(2)) +
    field('58', 'BR') +
    field('59', name) +
    field('60', city) +
    field('62', field('05', txid)) +
    '6304';
  return body + crc16(body);
}
