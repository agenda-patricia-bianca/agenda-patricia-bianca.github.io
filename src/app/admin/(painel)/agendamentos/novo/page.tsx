import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/auth';
import type { Service } from '@/lib/types';
import { NewAppointmentForm } from '@/components/admin/new-appointment-form';
import { EmptyState, PageHeader } from '@/components/admin/page-header';
import { uuid } from '@/lib/validation';

export const metadata: Metadata = { title: 'Novo agendamento' };

export default async function NewAppointmentPage({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  const { supabase, role } = await requireAdminPage();
  const { cliente } = await searchParams;
  const [{ data: services }, preset] = await Promise.all([
    supabase.from('services').select('id,name,description,price,duration_minutes,image_url,is_active,display_order')
      .is('archived_at', null).order('display_order').order('name'),
    cliente && uuid.safeParse(cliente).success
      ? supabase.from('clients').select('id,name,phone').eq('id', cliente).is('anonymized_at', null).maybeSingle().then((r) => r.data)
      : Promise.resolve(null),
  ]);
  return (
    <div className="max-w-3xl">
      <PageHeader title="Novo agendamento" subtitle="Cadastro manual (WhatsApp, telefone, presencial)." />
      {(services ?? []).length === 0
        ? <EmptyState>Cadastre um serviço antes de criar agendamentos.</EmptyState>
        : <NewAppointmentForm services={services as Service[]} owner={role === 'owner'} preset={preset} />}
    </div>
  );
}
