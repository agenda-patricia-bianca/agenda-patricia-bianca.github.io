'use client';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { ChevronLeft, ChevronRight, Loader2, RotateCcw } from 'lucide-react';
import { fetchAvailableDays, fetchSlots, type DayAvailability } from '@/app/agendar/actions';
import { formatPlainDate, formatTime } from '@/lib/format';

type Props = {
  serviceId: string;
  selected: { date: string | null; slot: string | null };
  onDate: (date: string) => void;
  onSlot: (slot: string, date: string) => void;
  /** Muda quando é preciso recarregar a disponibilidade (ex.: horário acabou de ser ocupado). */
  refreshKey?: number;
  emptyHint?: React.ReactNode;
};

const NETWORK_ERROR = 'Não foi possível falar com a agenda. Confira sua conexão e tente de novo.';

export function DateSlotPicker({ serviceId, selected, onDate, onSlot, refreshKey = 0, emptyHint }: Props) {
  const [days, setDays] = useState<DayAvailability[] | null>(null);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [daysError, setDaysError] = useState<string | null>(null);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [loadingSlots, startSlots] = useTransition();
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    setDays(null);
    setDaysError(null);
    fetchAvailableDays(serviceId)
      .then((r) => {
        if (!alive) return;
        if (r.ok) setDays(r.data ?? []);
        else setDaysError(r.error);
      })
      .catch(() => alive && setDaysError(NETWORK_ERROR));
    return () => {
      alive = false;
    };
  }, [serviceId, refreshKey, retry]);

  useEffect(() => {
    if (!selected.date) {
      setSlots(null);
      return;
    }
    const date = selected.date;
    setSlotsError(null);
    startSlots(async () => {
      try {
        const r = await fetchSlots(serviceId, date);
        if (r.ok) setSlots(r.data ?? []);
        else {
          setSlots([]);
          setSlotsError(r.error);
        }
      } catch {
        setSlots([]);
        setSlotsError(NETWORK_ERROR);
      }
    });
  }, [serviceId, selected.date, refreshKey, retry]);

  const grouped = useMemo(() => {
    const periods: Record<string, string[]> = { Manhã: [], Tarde: [], Noite: [] };
    (slots ?? []).forEach((s) => {
      const h = Number(formatTime(s).slice(0, 2));
      periods[h < 12 ? 'Manhã' : h < 18 ? 'Tarde' : 'Noite'].push(s);
    });
    return Object.entries(periods).filter(([, v]) => v.length);
  }, [slots]);

  const scroll = (dir: number) => scroller.current?.scrollBy({ left: dir * 260, behavior: 'smooth' });
  const retryButton = (
    <button type="button" onClick={() => setRetry((n) => n + 1)} className="btn-outline btn-sm mt-3">
      <RotateCcw className="size-3.5" /> Tentar de novo
    </button>
  );

  if (daysError && !days) {
    return (
      <div className="rounded-2xl border border-line bg-white p-5 text-sm text-cocoa" role="alert">
        {daysError}
        <div>{retryButton}</div>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <p className="label mb-0" id="dias-label">Escolha o dia</p>
          <div className="hidden gap-1 sm:flex">
            <button type="button" onClick={() => scroll(-1)} className="grid size-8 place-items-center rounded-full border border-line bg-white hover:bg-porcelain" aria-label="Dias anteriores"><ChevronLeft className="size-4" /></button>
            <button type="button" onClick={() => scroll(1)} className="grid size-8 place-items-center rounded-full border border-line bg-white hover:bg-porcelain" aria-label="Próximos dias"><ChevronRight className="size-4" /></button>
          </div>
        </div>

        {days === null ? (
          <div className="flex gap-2 overflow-hidden" aria-busy="true" aria-label="Carregando dias disponíveis">
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-[5.6rem] w-[4.4rem] shrink-0 animate-pulse rounded-2xl bg-porcelain" />)}
          </div>
        ) : days.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-white p-5 text-sm leading-relaxed text-cocoa">
            Não há horários livres para este procedimento nos próximos dias.
            {emptyHint && <div className="mt-3">{emptyHint}</div>}
          </div>
        ) : (
          <div ref={scroller} role="listbox" aria-labelledby="dias-label"
            className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pt-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {days.map((d) => {
              const active = selected.date === d.day;
              const few = d.slots > 0 && d.slots <= 2;
              return (
                <button key={d.day} type="button" role="option" aria-selected={active} onClick={() => onDate(d.day)}
                  aria-label={`${formatPlainDate(d.day)}${few ? ', últimos horários' : ''}`}
                  className={`relative flex w-[4.4rem] shrink-0 snap-start flex-col items-center rounded-2xl border px-2 py-2.5 transition ${
                    active ? 'border-rose-deep bg-gradient-to-br from-hot to-rose-deep text-white shadow-pink' : 'border-line bg-white text-ink hover:border-rose'}`}>
                  <span className={`text-[0.65rem] tracking-[0.14em] uppercase ${active ? 'text-white/85' : 'text-muted'}`}>
                    {formatPlainDate(d.day, { weekday: 'short' }).replace('.', '')}
                  </span>
                  <span className="font-display text-2xl leading-tight font-bold">{d.day.slice(8)}</span>
                  <span className={`text-[0.65rem] uppercase ${active ? 'text-white/80' : 'text-muted'}`}>
                    {formatPlainDate(d.day, { month: 'short' }).replace('.', '')}
                  </span>
                  {few && <span aria-hidden className={`absolute top-1.5 right-1.5 size-1.5 rounded-full ${active ? 'bg-white' : 'bg-rose-deep'}`} />}
                </button>
              );
            })}
          </div>
        )}
        {days && days.some((d) => d.slots > 0 && d.slots <= 2) && (
          <p className="mt-2 flex items-center gap-1.5 text-[0.72rem] text-muted"><span aria-hidden className="size-1.5 rounded-full bg-rose-deep" /> últimos horários do dia</p>
        )}
      </div>

      {selected.date && (
        <div className="animate-fade-in" aria-live="polite">
          <p className="label">Horários · <span className="normal-case tracking-normal">{formatPlainDate(selected.date)}</span></p>
          {loadingSlots || slots === null ? (
            <p className="flex items-center gap-2 py-4 text-sm text-muted"><Loader2 className="size-4 animate-spin" /> Buscando horários livres…</p>
          ) : slotsError ? (
            <div className="rounded-xl border border-line bg-white p-4 text-sm text-cocoa" role="alert">
              {slotsError}
              <div>{retryButton}</div>
            </div>
          ) : slots.length === 0 ? (
            <p className="rounded-xl bg-porcelain p-4 text-sm text-cocoa">Os horários deste dia acabaram de ser preenchidos. Escolha outro dia.</p>
          ) : (
            <div className="space-y-4">
              {grouped.map(([period, list]) => (
                <div key={period}>
                  <p className="mb-2 text-xs text-muted">{period}</p>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {list.map((s) => {
                      const active = selected.slot === s;
                      return (
                        <button key={s} type="button" onClick={() => onSlot(s, selected.date!)} aria-pressed={active}
                          className={`min-h-11 rounded-full border-2 py-2 text-sm font-semibold tabular-nums transition ${
                            active ? 'border-rose-deep bg-rose-deep text-white shadow-pink' : 'border-line bg-white hover:border-rose hover:text-rose-deep'}`}>
                          {formatTime(s)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
