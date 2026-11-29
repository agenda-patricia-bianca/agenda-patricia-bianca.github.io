'use client';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarClock, Loader2, X } from 'lucide-react';
import { cancelBookingAction, rescheduleBookingAction } from '@/app/agendar/actions';
import { formatPlainDate, formatTime } from '@/lib/format';
import { DateSlotPicker } from './date-slot-picker';

export function ManageBooking({ token, serviceId, canCancel, canReschedule, hasRules = false }: {
  token: string; serviceId: string; canCancel: boolean; canReschedule: boolean; hasRules?: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<'idle' | 'reschedule' | 'cancel'>('idle');
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => {
    setError(null);
    let r: { ok: boolean; error?: string };
    try {
      r = await fn();
    } catch {
      r = { ok: false, error: 'Não foi possível concluir agora. Confira sua conexão e tente de novo.' };
    }
    if (r.ok) {
      setMode('idle');
      router.refresh();
    } else {
      setError(r.error ?? 'Não foi possível concluir.');
      setRefreshKey((k) => k + 1);
      setSlot(null);
    }
  });

  if (mode === 'idle') {
    return (
      <div className="grid grid-cols-2 gap-3">
        {canReschedule && <button type="button" className="btn-outline" onClick={() => setMode('reschedule')}><CalendarClock className="size-4" /> Remarcar</button>}
        {canCancel && <button type="button" className={`btn-outline ${canReschedule ? '' : 'col-span-2'}`} onClick={() => setMode('cancel')}><X className="size-4" /> Cancelar</button>}
      </div>
    );
  }

  return (
    <div className="card animate-fade-in p-5">
      <div className="mb-4 flex items-center justify-between">
        <p className="display text-lg">{mode === 'reschedule' ? 'Remarcar horário' : 'Cancelar agendamento'}</p>
        <button type="button" onClick={() => { setMode('idle'); setError(null); }} className="grid size-8 place-items-center rounded-full hover:bg-porcelain" aria-label="Fechar"><X className="size-4" /></button>
      </div>
      {error && <p role="alert" className="mb-4 rounded-xl bg-blush/40 p-3 text-sm">{error}</p>}
      {hasRules && (
        <p className="mb-4 text-xs leading-relaxed text-muted">
          Antes de continuar, confira nas <Link href="/#regras" target="_blank" className="underline underline-offset-2 hover:text-ink">regras do salão</Link> como ficam o sinal e os prazos.
        </p>
      )}

      {mode === 'reschedule' ? (
        <>
          <DateSlotPicker serviceId={serviceId} selected={{ date, slot }} refreshKey={refreshKey}
            onDate={(d) => { setDate(d); setSlot(null); }} onSlot={(s) => setSlot(s)} />
          <button type="button" disabled={!slot || pending} className="btn-primary mt-6 w-full"
            onClick={() => slot && run(() => rescheduleBookingAction(token, slot))}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            {slot && date ? `Remarcar para ${formatPlainDate(date, { day: 'numeric', month: 'short' })} às ${formatTime(slot)}` : 'Escolha o novo horário'}
          </button>
        </>
      ) : (
        <>
          <p className="text-sm text-cocoa">Tem certeza? O horário será liberado para outras clientes.</p>
          <label htmlFor="reason" className="label mt-4">Motivo <span className="normal-case tracking-normal text-muted">(opcional)</span></label>
          <input id="reason" className="field" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
          <button type="button" disabled={pending} className="btn-rose mt-5 w-full"
            onClick={() => run(() => cancelBookingAction(token, reason || null))}>
            {pending && <Loader2 className="size-4 animate-spin" />} Confirmar cancelamento
          </button>
          <button type="button" disabled={pending} className="btn-ghost mt-2 w-full" onClick={() => { setMode('idle'); setError(null); }}>
            Manter agendamento
          </button>
        </>
      )}
    </div>
  );
}
