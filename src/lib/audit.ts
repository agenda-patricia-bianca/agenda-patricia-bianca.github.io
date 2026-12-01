import { formatBRL, formatDateTime, METHOD_LABEL, STATUS_LABEL } from './format';

export type AuditRow = {
  id: number;
  occurred_at: string;
  actor_email: string | null;
  actor_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  details: Record<string, unknown> | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
};

const ENTITY: Record<string, string> = {
  appointments: 'Agendamento', payments: 'Pagamento', services: 'Serviço', clients: 'Cliente', settings: 'Configurações',
  business_hours: 'Horário de funcionamento', schedule_blocks: 'Bloqueio de agenda', admin_users: 'Acesso ao painel',
  gallery_images: 'Galeria',
};
export const entityLabel = (e: string) => ENTITY[e] ?? e;

const IGNORED = new Set(['updated_at', 'amount_paid', 'payment_status', 'occupied', 'ends_at', 'confirmed_at', 'completed_at', 'cancelled_at', 'pix_check', 'pix_checked_at', 'deposit_due']);
const STATUS_KEYS = new Set(['status', 'starts_at', 'cancelled_by', 'cancel_reason', 'reschedule_count']);

function changedKeys(r: AuditRow) {
  if (!r.old_data || !r.new_data) return [];
  return Object.keys(r.new_data).filter((k) => !IGNORED.has(k) && JSON.stringify(r.old_data![k]) !== JSON.stringify(r.new_data![k]));
}

/** Texto legível de uma linha de auditoria; null = linha redundante (já descrita por outra). */
export function describeAudit(r: AuditRow): string | null {
  const d = (r.details ?? {}) as Record<string, string | number | null>;
  switch (r.action) {
    case 'status_change':
      return `Situação: ${STATUS_LABEL[String(d.from)] ?? d.from} → ${STATUS_LABEL[String(d.to)] ?? d.to}${d.reason ? ` (${d.reason})` : ''}`;
    case 'reschedule':
      return `Remarcado de ${formatDateTime(String(d.from))} para ${formatDateTime(String(d.to))}`;
    case 'payment_registered':
      return `Pagamento registrado: ${formatBRL(d.amount)} via ${METHOD_LABEL[String(d.method)] ?? d.method}`;
    case 'overpayment_authorized':
      return `Pagamento ACIMA do total autorizado: ${formatBRL(d.amount)} via ${METHOD_LABEL[String(d.method)] ?? d.method} — motivo: ${d.override_reason}`;
    case 'payment_voided':
      return `Pagamento${d.amount ? ` de ${formatBRL(d.amount)}` : ''} estornado — motivo: ${d.reason}`;
    case 'pix_received':
      return `Pix do sinal conferido: caiu (${formatBRL(d.amount)})`;
    case 'pix_not_found':
      return `Pix do sinal conferido: não caiu (${formatBRL(d.amount)})`;
    case 'client_anonymized':
      return 'Dados pessoais da cliente anonimizados (LGPD)';
  }
  if (r.entity === 'payments') return null; // já descrito pelas ações acima
  if (r.entity === 'appointments') {
    if (r.action === 'insert') return `Agendamento criado ${r.new_data?.source === 'admin' ? 'no painel' : 'pelo site'}`;
    if (r.action === 'update') {
      const keys = changedKeys(r);
      if (!r.actor_id) {
        const n = r.new_data ?? {};
        if (n.status === 'cancelled') return `Cancelado pela cliente${n.cancel_reason ? ` (${n.cancel_reason})` : ''}`;
        if (keys.includes('pix_reported_at')) return 'Cliente avisou que fez o Pix do sinal';
        if (keys.includes('starts_at')) return `Remarcado pela cliente para ${formatDateTime(String(n.starts_at))}`;
        return keys.length ? `Alterado pelo sistema (${keys.join(', ')})` : null;
      }
      const rest = keys.filter((k) => !STATUS_KEYS.has(k));
      if (!rest.length) return null;
      const parts = rest.map((k) =>
        k === 'total_price' ? `valor total ${formatBRL(String(r.old_data?.[k]))} → ${formatBRL(String(r.new_data?.[k]))}`
        : k === 'internal_notes' ? 'observações internas atualizadas'
        : k === 'booked_name' ? 'nome atualizado'
        : k);
      return `Alterado: ${parts.join('; ')}`;
    }
  }
  const label = entityLabel(r.entity);
  if (r.action === 'insert') return `${label} criado(a)`;
  if (r.action === 'delete') return `${label} excluído(a)`;
  const keys = changedKeys(r);
  return keys.length ? `${label} alterado(a): ${keys.join(', ')}` : null;
}
