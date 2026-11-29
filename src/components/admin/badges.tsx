import { PAYMENT_LABEL, STATUS_LABEL } from '@/lib/format';

const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-[#fbf0dc] text-[#8a6420]',
  confirmed: 'bg-[#e3eef0] text-[#2f6470]',
  completed: 'bg-[#e6efe6] text-[#3f6b44]',
  cancelled: 'bg-porcelain text-muted line-through decoration-1',
  no_show: 'bg-[#f6e3e1] text-[#9a4a40]',
};
const PAYMENT_STYLE: Record<string, string> = {
  pending: 'bg-[#f6e3e1] text-[#9a4a40]',
  partial: 'bg-[#fbf0dc] text-[#8a6420]',
  paid: 'bg-[#e6efe6] text-[#3f6b44]',
};
const STATUS_SHORT: Record<string, string> = {
  pending: 'Aguardando', confirmed: 'Confirmado', completed: 'Concluído', cancelled: 'Cancelado', no_show: 'Faltou',
};
const PAYMENT_SHORT: Record<string, string> = { pending: 'Pendente', partial: 'Parcial', paid: 'Quitado' };

export function StatusBadge({ status, long = false }: { status: string; long?: boolean }) {
  return <span className={`chip ${STATUS_STYLE[status] ?? ''}`}>{long ? STATUS_LABEL[status] : STATUS_SHORT[status]}</span>;
}
export function PaymentBadge({ status, long = false }: { status: string; long?: boolean }) {
  return <span className={`chip ${PAYMENT_STYLE[status] ?? ''}`}>{long ? PAYMENT_LABEL[status] : PAYMENT_SHORT[status]}</span>;
}
