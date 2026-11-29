import type { Metadata } from 'next';
import Image from 'next/image';
import { requireAdminPage } from '@/lib/auth';
import type { GalleryImage } from '@/lib/types';
import { deleteGalleryAction, updateGalleryAction, uploadGalleryAction } from '@/app/admin/actions/catalog';
import { ActionForm, ConfirmSubmit, SubmitButton } from '@/components/admin/forms';
import { EmptyState, PageHeader, Section } from '@/components/admin/page-header';
import { ImageField } from '@/components/admin/image-field';

export const metadata: Metadata = { title: 'Galeria' };

export default async function GalleryPage() {
  const { supabase } = await requireAdminPage({ owner: true });
  const { data } = await supabase.from('gallery_images').select('*').order('display_order').order('created_at', { ascending: false });
  const images = (data ?? []) as GalleryImage[];
  return (
    <div>
      <PageHeader title="Galeria" subtitle="Fotos dos trabalhos exibidas na página inicial." />
      <Section title="Enviar fotos" className="mb-6">
        <ActionForm action={uploadGalleryAction} resetOnSuccess className="space-y-4">
          <ImageField name="images" multiple label="Fotos (até 10 por vez)" />
          <div><label className="label" htmlFor="alt_text">Descrição <span className="normal-case tracking-normal text-muted">(ajuda na acessibilidade)</span></label>
            <input id="alt_text" name="alt_text" maxLength={160} className="field" placeholder="Ex.: Alongamento nude com francesinha" /></div>
          <SubmitButton pendingText="Enviando…">Publicar</SubmitButton>
        </ActionForm>
      </Section>

      {images.length === 0 ? <EmptyState>Nenhuma foto publicada ainda.</EmptyState> : (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {images.map((g) => (
            <li key={g.id} className="card overflow-hidden">
              <div className="relative aspect-[4/5] bg-nude">
                <Image src={g.image_url} alt={g.alt_text ?? ''} fill sizes="(max-width:768px) 50vw, 25vw" className={`object-cover ${g.is_published ? '' : 'opacity-40'}`} />
              </div>
              <ActionForm action={updateGalleryAction.bind(null, g.id)} className="space-y-2 p-3">
                <input name="alt_text" defaultValue={g.alt_text ?? ''} maxLength={160} className="field py-2 text-sm" placeholder="Descrição" aria-label="Descrição" />
                <div className="flex items-center gap-2">
                  <input name="display_order" type="number" min={0} max={999} defaultValue={g.display_order} className="field w-20 py-2 text-sm" aria-label="Ordem" />
                  <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" name="is_published" defaultChecked={g.is_published} className="accent-rose-deep" /> Visível</label>
                </div>
                <SubmitButton className="btn-outline btn-sm w-full">Salvar</SubmitButton>
              </ActionForm>
              <ActionForm action={deleteGalleryAction.bind(null, g.id)} className="px-3 pb-3">
                <ConfirmSubmit confirmText="Confirmar exclusão" className="btn-ghost btn-sm w-full">Excluir</ConfirmSubmit>
              </ActionForm>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
