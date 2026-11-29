'use client';
import { useEffect, useState } from 'react';
import { Search, UserPlus, X } from 'lucide-react';
import { createAppointmentAction } from '@/app/admin/actions/appointments';
import { searchClients } from '@/app/admin/actions/catalog';
import { formatBRL, formatDuration, formatPhone, maskPhone } from '@/lib/format';
import type { Service } from '@/lib/types';
import { ActionForm, SubmitButton } from './forms';
import { SlotChooser } from './slot-chooser';

type ClientHit = { id: string; name: string; phone: string | null };

export function NewAppointmentForm({ services, owner, preset }: { services: Service[]; owner: boolean; preset?: ClientHit | null }) {
  const [serviceId, setServiceId] = useState<string>('');
  const [client, setClient] = useState<ClientHit | null>(preset ?? null);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<ClientHit[]>([]);
  const [isNew, setIsNew] = useState(false);
  const [phone, setPhone] = useState('');
  const service = services.find((s) => s.id === serviceId);

  useEffect(() => {
    if (client || isNew || q.trim().length < 2) {
      setHits([]);
      return;
    }
    const t = setTimeout(async () => setHits(await searchClients(q)), 250);
    return () => clearTimeout(t);
  }, [q, client, isNew]);

  return (
    <ActionForm action={createAppointmentAction} className="space-y-6">
      <section className="card space-y-4 p-5">
        <h2 className="text-xs font-medium tracking-[0.16em] text-cocoa uppercase">Cliente</h2>
        <input type="hidden" name="clientId" value={client?.id ?? ''} />
        {client ? (
          <div className="flex items-center justify-between rounded-xl bg-porcelain/70 px-4 py-3">
            <div><p className="font-medium">{client.name}</p><p className="text-sm text-cocoa">{formatPhone(client.phone)}</p></div>
            <button type="button" onClick={() => setClient(null)} className="grid size-8 place-items-center rounded-full hover:bg-white" aria-label="Trocar cliente"><X className="size-4" /></button>
          </div>
        ) : isNew ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="nc-name">Nome</label><input id="nc-name" name="name" className="field" required minLength={2} maxLength={80} /></div>
            <div><label className="label" htmlFor="nc-phone">Telefone</label><input id="nc-phone" name="phone" type="tel" className="field" required value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} placeholder="(11) 90000-0000" /></div>
            <p className="text-xs text-muted sm:col-span-2">Se o telefone já existir, o agendamento é ligado à cadastrada (sem duplicar).</p>
            <button type="button" onClick={() => setIsNew(false)} className="text-left text-sm text-rose-deep sm:col-span-2">Buscar cliente existente</button>
          </div>
        ) : (
          <div>
            <div className="relative">
              <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
              <input className="field pl-10" placeholder="Buscar por nome ou telefone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar cliente" />
            </div>
            {hits.length > 0 && (
              <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
                {hits.map((h) => (
                  <li key={h.id}>
                    <button type="button" onClick={() => setClient(h)} className="flex w-full justify-between px-4 py-2.5 text-left text-sm hover:bg-porcelain">
                      <span>{h.name}</span><span className="text-muted">{formatPhone(h.phone)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" onClick={() => setIsNew(true)} className="mt-3 inline-flex items-center gap-2 text-sm text-rose-deep"><UserPlus className="size-4" /> Nova cliente</button>
          </div>
        )}
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="text-xs font-medium tracking-[0.16em] text-cocoa uppercase">Procedimento e horário</h2>
        <div>
          <label className="label" htmlFor="serviceId">Serviço</label>
          <select id="serviceId" name="serviceId" className="field" required value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
            <option value="">Selecione…</option>
            {services.map((s) => <option key={s.id} value={s.id}>{s.name} · {formatDuration(s.duration_minutes)} · {formatBRL(s.price)}{s.is_active ? '' : ' (inativo no site)'}</option>)}
          </select>
        </div>
        <SlotChooser serviceId={serviceId || null} />
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="text-xs font-medium tracking-[0.16em] text-cocoa uppercase">Detalhes</h2>
        {owner && (
          <div>
            <label className="label" htmlFor="price">Valor total</label>
            <input id="price" name="price" inputMode="decimal" className="field max-w-[12rem]" placeholder={service ? formatBRL(service.price) : 'Preço do serviço'} />
            <p className="mt-1 text-xs text-muted">Deixe em branco para usar o preço do serviço.</p>
          </div>
        )}
        <div>
          <label className="label" htmlFor="notes">Observações internas</label>
          <textarea id="notes" name="notes" maxLength={2000} className="field min-h-20" />
        </div>
        <label className="flex items-center gap-3 text-sm"><input type="checkbox" name="confirmed" defaultChecked className="size-4 accent-rose-deep" /> Já confirmado</label>
      </section>

      <SubmitButton className="btn-primary w-full sm:w-auto" pendingText="Salvando…">Criar agendamento</SubmitButton>
    </ActionForm>
  );
}
