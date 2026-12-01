import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/auth';
import { formatPhone } from '@/lib/format';
import type { Settings } from '@/lib/types';
import { saveSettingsAction } from '@/app/admin/actions/catalog';
import { ActionForm, SubmitButton } from '@/components/admin/forms';
import { PageHeader } from '@/components/admin/page-header';
import { ImageField } from '@/components/admin/image-field';
import { PIX_KEY_LABEL, displayPixKey } from '@/lib/pix';

export const metadata: Metadata = { title: 'Configurações' };

export default async function SettingsPage() {
  const { supabase } = await requireAdminPage({ owner: true });
  const { data } = await supabase.from('settings').select('*').eq('id', true).single();
  const s = data as Settings;
  const waLocal = s.whatsapp_number ? formatPhone(s.whatsapp_number.replace(/^55/, '')) : '';
  const money = (v: string | null) => (v ? Number(v).toFixed(2).replace('.', ',') : '');

  return (
    <div className="max-w-3xl">
      <PageHeader title="Configurações" subtitle="Tudo que aparece no site e as regras da agenda." />
      <ActionForm action={saveSettingsAction} className="space-y-6" successMessage="Configurações salvas.">
        <Group title="Identidade e contato">
          <Field label="Nome exibido" name="business_name" defaultValue={s.business_name} required />
          <Field label="Frase de apresentação" name="tagline" defaultValue={s.tagline} hint="Aparece abaixo do nome, na abertura do site." max={120} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="WhatsApp (com DDD)" name="whatsapp_number" defaultValue={waLocal} placeholder="(11) 90000-0000" type="tel" />
            <Field label="Instagram" name="instagram_url" defaultValue={s.instagram_url} placeholder="@seuperfil ou link" />
          </div>
        </Group>

        <Group title="Localização e atendimento">
          <Field label="Endereço" name="address_line" defaultValue={s.address_line} max={200} />
          <Area label="Complemento / referências" name="address_details" defaultValue={s.address_details} max={300} rows={2} />
          <Field label="Link do mapa (Google Maps)" name="maps_url" defaultValue={s.maps_url} placeholder="https://maps.app.goo.gl/…" />
          <Area label="Informações sobre o atendimento" name="service_info" defaultValue={s.service_info} max={1000} hint="Ex.: atendimento com hora marcada, estacionamento, acessibilidade." />
        </Group>

        <Group title="Textos do site">
          <Area label="Sobre mim" name="about_text" defaultValue={s.about_text} max={2000} rows={6} />
          <Area label="Extras (abaixo dos serviços)" name="extras" defaultValue={s.extras} max={1000} rows={4} hint="Um por linha, no formato Nome: valor — ex.: “Reposição de unha: R$ 10,00 a unidade”. Deixe em branco para não mostrar." />
          <Area label="Regras do salão" name="salon_rules" defaultValue={s.salon_rules} max={5000} rows={8} hint="Exibidas na página inicial. Comece cada regra com número (1., 2., …) e, se quiser, um título antes de dois-pontos — ex.: “3. Atrasos: tolerância de…”. Assim elas aparecem como lista." />
          <div className="grid gap-6 sm:grid-cols-2">
            <ImageField name="hero_image_url" current={s.hero_image_url} label="Foto de capa" />
            <ImageField name="about_image_url" current={s.about_image_url} label="Foto do 'Sobre mim'" round />
          </div>
        </Group>

        <Group title="Agenda online">
          <Toggle name="booking_enabled" label="Agenda online aberta" defaultChecked={s.booking_enabled} hint="Desligue para pausar novos agendamentos pelo site." />
          <Toggle name="auto_confirm" label="Confirmar automaticamente" defaultChecked={s.auto_confirm} hint="Desligado: cada pedido fica 'aguardando confirmação' (o horário já fica reservado)." />
          <div className="grid gap-4 sm:grid-cols-2">
            <Num label="Grade de horários (min)" name="slot_interval_minutes" defaultValue={s.slot_interval_minutes} min={5} max={240} hint="De quanto em quanto tempo os horários são oferecidos." />
            <Num label="Intervalo entre atendimentos (min)" name="buffer_minutes" defaultValue={s.buffer_minutes} min={0} max={240} hint="Tempo para limpeza/esterilização após cada cliente." />
            <Num label="Antecedência mínima (horas)" name="min_advance_hours" defaultValue={s.min_advance_hours} min={0} max={720} />
            <Num label="Agenda aberta até (dias)" name="max_advance_days" defaultValue={s.max_advance_days} min={1} max={365} />
          </div>
        </Group>

        <Group title="Cancelamento e remarcação pela cliente">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-3">
              <Toggle name="allow_client_cancel" label="Permitir cancelar pelo link" defaultChecked={s.allow_client_cancel} />
              <Num label="Até quantas horas antes" name="cancel_min_hours" defaultValue={s.cancel_min_hours} min={0} max={720} />
            </div>
            <div className="space-y-3">
              <Toggle name="allow_client_reschedule" label="Permitir remarcar pelo link" defaultChecked={s.allow_client_reschedule} />
              <Num label="Até quantas horas antes" name="reschedule_min_hours" defaultValue={s.reschedule_min_hours} min={0} max={720} />
            </div>
          </div>
          <p className="text-xs text-muted">Fora do prazo, a cliente é orientada a falar pelo WhatsApp. Você sempre pode cancelar/remarcar pelo painel.</p>
        </Group>

        <Group title="Sinal pelo Pix">
          <p className="text-sm text-cocoa">Depois de solicitar o horário, a cliente vê o Pix do sinal, paga e toca em “Já fiz o Pix”. Você recebe um e-mail e responde no agendamento: <strong className="font-medium">caiu</strong> (registra o pagamento e confirma o horário) ou <strong className="font-medium">não caiu</strong> (continua pendente). Deixe o valor vazio para não pedir sinal.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Valor do sinal (R$)" name="deposit_amount" defaultValue={money(s.deposit_amount)} placeholder="Ex.: 50,00" hint="Descontado do valor do procedimento." />
            <div>
              <label className="label" htmlFor="pix_key_type">Tipo da chave Pix</label>
              <select id="pix_key_type" name="pix_key_type" defaultValue={s.pix_key_type ?? ''} className="field">
                <option value="">Escolha…</option>
                {Object.entries(PIX_KEY_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          </div>
          <Field label="Chave Pix" name="pix_key" defaultValue={s.pix_key && s.pix_key_type ? displayPixKey(s.pix_key_type, s.pix_key) : s.pix_key} max={100} hint="A chave aparece para a cliente copiar." />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome do recebedor" name="pix_holder" defaultValue={s.pix_holder} max={60} hint="Como aparece no seu banco. Usado no Pix copia e cola." />
            <Field label="Cidade do recebedor" name="pix_city" defaultValue={s.pix_city} max={40} hint="Usada no Pix copia e cola." />
          </div>
          <p className="text-xs text-muted">Com nome e cidade preenchidos, a cliente recebe o código “Pix copia e cola” com o valor já preenchido. Sem eles, ela vê só a chave. O site não faz cobranças: o dinheiro vai direto para a sua conta.</p>
        </Group>

        <Group title="Confirmação">
          <Area label="Orientações após o agendamento" name="booking_instructions" defaultValue={s.booking_instructions} max={1000} hint="Ex.: tolerância de atraso, o que trazer." />
        </Group>

        <div className="sticky bottom-4 z-10">
          <SubmitButton className="btn-primary w-full shadow-soft sm:w-auto" pendingText="Salvando…">Salvar configurações</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="card space-y-4 p-5 md:p-6">
      <legend className="sr-only">{title}</legend>
      <h2 className="text-xs font-medium tracking-[0.16em] text-cocoa uppercase">{title}</h2>
      {children}
    </fieldset>
  );
}
function Field({ label, name, defaultValue, hint, placeholder, required, max = 500, type = 'text' }: {
  label: string; name: string; defaultValue?: string | null; hint?: string; placeholder?: string; required?: boolean; max?: number; type?: string;
}) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} type={type} defaultValue={defaultValue ?? ''} placeholder={placeholder} required={required} maxLength={max} className="field" />
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}
function Area({ label, name, defaultValue, hint, max, rows = 3 }: { label: string; name: string; defaultValue?: string | null; hint?: string; max: number; rows?: number }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <textarea id={name} name={name} defaultValue={defaultValue ?? ''} maxLength={max} rows={rows} className="field" />
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}
function Num({ label, name, defaultValue, min, max, hint }: { label: string; name: string; defaultValue: number; min: number; max: number; hint?: string }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} type="number" inputMode="numeric" min={min} max={max} defaultValue={defaultValue} required className="field" />
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}
function Toggle({ name, label, defaultChecked, hint }: { name: string; label: string; defaultChecked: boolean; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="peer sr-only" />
      <span className="relative mt-0.5 h-6 w-11 shrink-0 rounded-full bg-line transition peer-checked:bg-rose-deep peer-focus-visible:ring-2 peer-focus-visible:ring-rose after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
      <span className="text-sm"><span className="font-medium">{label}</span>{hint && <span className="block text-xs text-muted">{hint}</span>}</span>
    </label>
  );
}
