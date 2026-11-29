import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/auth';
import { createClientAction } from '@/app/admin/actions/catalog';
import { ActionForm, SubmitButton } from '@/components/admin/forms';
import { PageHeader } from '@/components/admin/page-header';
import { PhoneInput } from '@/components/admin/phone-input';

export const metadata: Metadata = { title: 'Nova cliente' };

export default async function NewClientPage() {
  await requireAdminPage();
  return (
    <div className="max-w-xl">
      <PageHeader title="Nova cliente" subtitle="O telefone é único: se já existir, avisamos para não duplicar." />
      <ActionForm action={createClientAction} className="card space-y-4 p-5">
        <div><label className="label" htmlFor="name">Nome</label><input id="name" name="name" required minLength={2} maxLength={80} className="field" /></div>
        <div><label className="label" htmlFor="phone">Telefone</label><PhoneInput id="phone" name="phone" required /></div>
        <div><label className="label" htmlFor="internal_notes">Observações internas</label><textarea id="internal_notes" name="internal_notes" maxLength={2000} className="field min-h-24" placeholder="Preferências, formato e cores favoritos…" /></div>
        <SubmitButton>Cadastrar</SubmitButton>
      </ActionForm>
    </div>
  );
}
