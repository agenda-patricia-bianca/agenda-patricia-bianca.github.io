import { saveServiceAction } from '@/app/admin/actions/catalog';
import type { Service } from '@/lib/types';
import { ActionForm, SubmitButton } from './forms';
import { ImageField } from './image-field';

export function ServiceForm({ service }: { service?: Service }) {
  return (
    <ActionForm action={saveServiceAction.bind(null, service?.id ?? null)} resetOnSuccess={!service} className="space-y-4">
      <div><label className="label" htmlFor="name">Nome</label><input id="name" name="name" required maxLength={80} defaultValue={service?.name} className="field" placeholder="Ex.: Alongamento em fibra de vidro" /></div>
      <div><label className="label" htmlFor="description">Descrição</label><textarea id="description" name="description" maxLength={1000} defaultValue={service?.description ?? ''} className="field min-h-24" /></div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div><label className="label" htmlFor="price">Preço (R$)</label><input id="price" name="price" inputMode="decimal" required defaultValue={service ? Number(service.price).toFixed(2).replace('.', ',') : ''} className="field" placeholder="0,00" /></div>
        <div><label className="label" htmlFor="duration_minutes">Duração (min)</label><input id="duration_minutes" name="duration_minutes" type="number" min={5} max={720} step={5} required defaultValue={service?.duration_minutes ?? ''} className="field" /></div>
        <div><label className="label" htmlFor="display_order">Ordem</label><input id="display_order" name="display_order" type="number" min={0} max={999} defaultValue={service?.display_order ?? 0} className="field" /></div>
      </div>
      <div>
        <label className="label" htmlFor="duration_label">Duração exibida no site <span className="normal-case tracking-normal text-muted">(opcional)</span></label>
        <input id="duration_label" name="duration_label" maxLength={40} defaultValue={service?.duration_label ?? ''} className="field" placeholder="Ex.: 2h30 a 3h" />
        <p className="mt-1 text-xs text-muted">Aparece para a cliente no lugar da duração. A agenda reserva o tempo do campo "Duração (min)": use ali o tempo máximo.</p>
      </div>
      <ImageField current={service?.image_url} label="Imagem ilustrativa" round />
      <label className="flex items-center gap-3 text-sm"><input type="checkbox" name="is_active" defaultChecked={service?.is_active ?? true} className="size-4 accent-rose-deep" /> Disponível para agendamento no site</label>
      <SubmitButton pendingText="Salvando…">{service ? 'Salvar alterações' : 'Adicionar serviço'}</SubmitButton>
    </ActionForm>
  );
}
