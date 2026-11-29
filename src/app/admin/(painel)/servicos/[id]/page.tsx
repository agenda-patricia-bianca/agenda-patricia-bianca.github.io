import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireAdminPage } from '@/lib/auth';
import { uuid } from '@/lib/validation';
import type { Service } from '@/lib/types';
import { PageHeader, Section } from '@/components/admin/page-header';
import { ServiceForm } from '@/components/admin/service-form';

export const metadata: Metadata = { title: 'Editar serviço' };

export default async function EditServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireAdminPage({ owner: true });
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { data } = await supabase.from('services').select('*').eq('id', id).maybeSingle();
  if (!data) notFound();
  return (
    <div className="max-w-2xl">
      <Link href="/admin/servicos" className="mb-4 inline-flex items-center gap-1 text-sm text-cocoa hover:text-ink"><ArrowLeft className="size-4" /> Serviços</Link>
      <PageHeader title={(data as Service).name} subtitle="Mudanças de preço valem para novos agendamentos; os já marcados mantêm o valor original." />
      <Section><ServiceForm service={data as Service} /></Section>
    </div>
  );
}
