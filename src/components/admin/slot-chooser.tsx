'use client';
import { useEffect, useState, useTransition } from 'react';
import { Loader2 } from 'lucide-react';
import { adminSlots } from '@/app/admin/actions/appointments';
import { formatTime, spDate } from '@/lib/format';

/**
 * Escolha de horário no painel: mostra os horários livres da grade e permite
 * um "encaixe" com hora livre (continua impedido de sobrepor outro atendimento).
 */
export function SlotChooser({ serviceId, excludeId, defaultDate }: { serviceId: string | null; excludeId?: string; defaultDate?: string }) {
  const [date, setDate] = useState(defaultDate ?? spDate());
  const [slots, setSlots] = useState<string[] | null>(null);
  const [slot, setSlot] = useState('');
  const [custom, setCustom] = useState(false);
  const [time, setTime] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, start] = useTransition();

  useEffect(() => {
    setSlot('');
    if (!serviceId || !date) {
      setSlots(null);
      return;
    }
    start(async () => {
      const r = await adminSlots(serviceId, date, excludeId);
      if (r.ok) {
        setSlots(r.data ?? []);
        setError(null);
      } else {
        setSlots([]);
        setError(r.error);
      }
    });
  }, [serviceId, date, excludeId]);

  return (
    <div className="space-y-4">
      <div>
        <label className="label" htmlFor="slot-date">Data</label>
        <input id="slot-date" type="date" name="date" className="field max-w-xs" value={date} required onChange={(e) => setDate(e.target.value)} />
      </div>

      {!custom && (
        <div>
          <p className="label">Horários livres</p>
          {!serviceId ? <p className="text-sm text-muted">Escolha o serviço primeiro.</p>
            : loading || slots === null ? <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" /> Carregando…</p>
            : slots.length === 0 ? <p className="text-sm text-cocoa">Nenhum horário livre nesta data dentro do expediente. Use o encaixe, se quiser.</p>
            : (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                {slots.map((s) => (
                  <button key={s} type="button" onClick={() => setSlot(s)}
                    className={`rounded-xl border py-2 text-sm tabular-nums ${slot === s ? 'border-rose-deep bg-rose-deep text-white' : 'border-line bg-white hover:border-rose'}`}>
                    {formatTime(s)}
                  </button>
                ))}
              </div>
            )}
          {error && <p className="mt-2 text-sm text-rose-deep">{error}</p>}
          <input type="hidden" name="slot" value={slot} />
        </div>
      )}

      <label className="flex items-start gap-3 text-sm text-cocoa">
        <input type="checkbox" name="ignoreRules" checked={custom} onChange={(e) => { setCustom(e.target.checked); setSlot(''); }} className="mt-0.5 size-4 accent-rose-deep" />
        <span>Encaixe com horário livre <span className="block text-xs text-muted">Ignora a grade, o expediente e os bloqueios. Nunca permite sobrepor outro atendimento.</span></span>
      </label>
      {custom && (
        <div>
          <label className="label" htmlFor="slot-time">Hora de início</label>
          <input id="slot-time" type="time" name="time" step={300} required className="field max-w-[10rem]" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
      )}
    </div>
  );
}
