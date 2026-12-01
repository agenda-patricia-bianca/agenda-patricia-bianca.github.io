import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { Appointment } from '@/lib/types';
import { formatBRL, formatDayMonth, formatPhone, formatTime } from '@/lib/format';
import { PaymentBadge, StatusBadge } from './badges';

export function AppointmentRow({ a, showDate = false, showMoney = true }: { a: Appointment; showDate?: boolean; showMoney?: boolean }) {
  const remaining = Math.max(Number(a.total_price) - Number(a.amount_paid), 0);
  return (
    <Link href={`/admin/agendamentos/${a.id}`}
      className={`group flex items-center gap-4 rounded-2xl border border-line bg-white p-3.5 transition hover:border-rose hover:shadow-card ${a.status === 'cancelled' ? 'opacity-60' : ''}`}>
      <div className="w-14 shrink-0 text-center">
        {showDate && <p className="text-[0.68rem] text-muted">{formatDayMonth(a.starts_at)}</p>}
        <p className="font-display text-xl leading-none font-medium tabular-nums">{formatTime(a.starts_at)}</p>
        <p className="mt-0.5 text-[0.68rem] text-muted tabular-nums">até {formatTime(a.ends_at)}</p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{a.clients?.name ?? a.booked_name}</p>
        <p className="truncate text-sm text-cocoa">{a.service_name}{a.clients?.phone ? ` · ${formatPhone(a.clients.phone)}` : ''}</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <StatusBadge status={a.status} />
          {a.pix_reported_at && !a.pix_check && (a.status === 'pending' || a.status === 'confirmed') && (
            <span className="inline-flex items-center rounded-full bg-[#fbf0dc] px-2 py-0.5 text-[0.68rem] font-medium text-[#8a6420]">Pix enviado · conferir</span>
          )}
          {showMoney && a.status !== 'cancelled' && <PaymentBadge status={a.payment_status} />}
        </div>
      </div>
      {showMoney && (
        <div className="hidden shrink-0 text-right text-sm sm:block">
          <p className="font-medium">{formatBRL(a.total_price)}</p>
          {remaining > 0 && a.status !== 'cancelled' && <p className="text-xs text-[#9a4a40]">falta {formatBRL(remaining)}</p>}
        </div>
      )}
      <ChevronRight className="size-4 shrink-0 text-muted transition group-hover:translate-x-0.5" />
    </Link>
  );
}

export const APPOINTMENT_SELECT =
  'id,code,client_id,booked_name,service_id,service_name,duration_minutes,starts_at,ends_at,status,total_price,amount_paid,payment_status,client_notes,internal_notes,source,cancel_reason,cancelled_by,reschedule_count,created_at,deposit_due,pix_reported_at,pix_check,clients(id,name,phone)';
