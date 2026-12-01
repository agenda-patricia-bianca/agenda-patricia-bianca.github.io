'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireAdminAction } from '@/lib/auth';
import { actionError, friendlyError, type ActionResult } from '@/lib/errors';
import { spToISO, addDays, normalizePhone } from '@/lib/format';
import { firstError, hhmm, isoDate, moneyField, nameField, optionalText, phoneField, uuid } from '@/lib/validation';
import { isFile, removeImage, uploadImage } from '@/lib/storage';
import { normalizePixKey, type PixKeyType } from '@/lib/pix';

const refreshSite = () => {
  revalidatePath('/', 'layout');
};

// ================================================================ CLIENTES

const clientSchema = z.object({
  name: nameField,
  phone: phoneField,
  internal_notes: optionalText(2000),
});

export async function createClientAction(_: unknown, form: FormData): Promise<ActionResult> {
  let id: string;
  try {
    const ctx = await requireAdminAction();
    const parsed = clientSchema.safeParse(Object.fromEntries(form));
    if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
    // evita duplicidade: telefone já cadastrado → aponta a cliente existente
    const { data: existing } = await ctx.supabase.from('clients').select('id,name').eq('phone', parsed.data.phone).maybeSingle();
    if (existing) return { ok: false, error: `Já existe uma cliente com este telefone: ${existing.name}.` };
    const { data, error } = await ctx.supabase.from('clients').insert(parsed.data).select('id').single();
    if (error) throw error;
    id = data.id;
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
  revalidatePath('/admin/clientes');
  redirect(`/admin/clientes/${id}`);
}

export async function updateClientAction(id: string, _: unknown, form: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction();
    const parsed = clientSchema.safeParse(Object.fromEntries(form));
    if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
    const { data: dup } = await ctx.supabase.from('clients').select('id,name').eq('phone', parsed.data.phone).neq('id', id).maybeSingle();
    if (dup) return { ok: false, error: `Este telefone já pertence a ${dup.name}.` };
    const { error } = await ctx.supabase.from('clients').update(parsed.data).eq('id', uuid.parse(id));
    if (error) throw error;
    revalidatePath('/admin/clientes', 'layout');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function anonymizeClientAction(id: string, _: unknown, __: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction({ owner: true });
    const { error } = await ctx.supabase.rpc('admin_anonymize_client', { p_client_id: uuid.parse(id) });
    if (error) throw error;
    revalidatePath('/admin', 'layout');
    return { ok: true, message: 'Dados pessoais removidos.' };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/** Busca de clientes para o agendamento manual. */
export async function searchClients(q: string) {
  const ctx = await requireAdminAction();
  const term = q.trim().slice(0, 60);
  if (term.length < 2) return [];
  const digits = term.replace(/\D/g, '');
  let query = ctx.supabase.from('clients').select('id,name,phone').is('anonymized_at', null).limit(8);
  if (digits.length >= 3) query = query.like('phone', `%${digits}%`);
  else query = query.ilike('name', `%${term.replace(/[%_\\]/g, '')}%`);
  const { data } = await query.order('name');
  return (data ?? []) as { id: string; name: string; phone: string | null }[];
}

// ================================================================ SERVIÇOS

const serviceSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do serviço.').max(80),
  description: optionalText(1000),
  price: moneyField,
  duration_minutes: z.coerce.number().int().min(5, 'Duração mínima de 5 minutos.').max(720, 'Duração máxima de 12 horas.'),
  duration_label: optionalText(40),
  display_order: z.coerce.number().int().min(0).max(999).default(0),
  is_active: z.string().optional().transform((v) => v === 'on'),
});

export async function saveServiceAction(id: string | null, _: unknown, form: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction({ owner: true });
    const parsed = serviceSchema.safeParse({
      name: form.get('name'), description: form.get('description'), price: form.get('price'),
      duration_minutes: form.get('duration_minutes'), duration_label: form.get('duration_label'), display_order: form.get('display_order') || 0,
      is_active: form.get('is_active') ?? undefined,
    });
    if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
    const row: Record<string, unknown> = { ...parsed.data };

    let previous: string | null = null;
    if (id) {
      const { data } = await ctx.supabase.from('services').select('image_url').eq('id', id).single();
      previous = data?.image_url ?? null;
    }
    const file = form.get('image');
    if (isFile(file)) row.image_url = (await uploadImage(ctx, file, 'servicos')).url;
    else if (form.get('image_remove') === '1') row.image_url = null;

    const { error } = id
      ? await ctx.supabase.from('services').update(row).eq('id', uuid.parse(id))
      : await ctx.supabase.from('services').insert(row);
    if (error) throw error;
    if (previous && 'image_url' in row && row.image_url !== previous) await removeImage(ctx, previous);
    refreshSite();
    return { ok: true, message: id ? 'Serviço atualizado.' : 'Serviço criado.' };
  } catch (e) {
    return { ok: false, error: actionError(e) };
  }
}

/** Exclui; se já houver agendamentos ligados, arquiva (mantém o histórico). */
export async function deleteServiceAction(id: string, _: unknown, __: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction({ owner: true });
    const sid = uuid.parse(id);
    const { count } = await ctx.supabase.from('appointments').select('id', { count: 'exact', head: true }).eq('service_id', sid);
    if (count && count > 0) {
      const { error } = await ctx.supabase.from('services').update({ archived_at: new Date().toISOString(), is_active: false }).eq('id', sid);
      if (error) throw error;
      refreshSite();
      return { ok: true, message: 'Serviço arquivado (há agendamentos no histórico).' };
    }
    const { data } = await ctx.supabase.from('services').select('image_url').eq('id', sid).single();
    const { error } = await ctx.supabase.from('services').delete().eq('id', sid);
    if (error) throw error;
    await removeImage(ctx, data?.image_url);
    refreshSite();
    return { ok: true, message: 'Serviço excluído.' };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function restoreServiceAction(id: string, _: unknown, __: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction({ owner: true });
    const { error } = await ctx.supabase.from('services').update({ archived_at: null }).eq('id', uuid.parse(id));
    if (error) throw error;
    refreshSite();
    return { ok: true, message: 'Serviço restaurado (inativo). Ative-o para aparecer no site.' };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

// ================================================================ HORÁRIOS E BLOQUEIOS

export async function addHoursAction(_: unknown, form: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction({ owner: true });
    const days = form.getAll('weekday').map((d) => z.coerce.number().int().min(0).max(6).parse(d));
    if (!days.length) return { ok: false, error: 'Selecione pelo menos um dia.' };
    const start = hhmm.parse(form.get('start_time'));
    const end = hhmm.parse(form.get('end_time'));
    if (start >= end) return { ok: false, error: 'O horário final deve ser depois do inicial.' };
    const { error } = await ctx.supabase.from('business_hours').insert(days.map((weekday) => ({ weekday, start_time: start, end_time: end })));
    if (error) throw error;
    refreshSite();
    return { ok: true, message: 'Horário adicionado.' };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? 'Horário inválido.' : friendlyError(e) };
  }
}

export async function deleteHoursAction(id: string, _: unknown, __: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction({ owner: true });
    const { error } = await ctx.supabase.from('business_hours').delete().eq('id', uuid.parse(id));
    if (error) throw error;
    refreshSite();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function addBlockAction(_: unknown, form: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction();
    const kind = form.get('kind') === 'days' ? 'days' : 'hours';
    const reason = optionalText(200).parse(form.get('reason'));
    let starts: string, ends: string;
    if (kind === 'days') {
      const from = isoDate.parse(form.get('from'));
      const to = isoDate.parse(form.get('to') || form.get('from'));
      if (to < from) return { ok: false, error: 'A data final deve ser igual ou depois da inicial.' };
      starts = spToISO(from, '00:00');
      ends = spToISO(addDays(to, 1), '00:00');
    } else {
      const date = isoDate.parse(form.get('date'));
      const s = hhmm.parse(form.get('start_time'));
      const e = hhmm.parse(form.get('end_time'));
      if (s >= e) return { ok: false, error: 'O horário final deve ser depois do inicial.' };
      starts = spToISO(date, s);
      ends = spToISO(date, e);
    }
    const { error } = await ctx.supabase.from('schedule_blocks').insert({ starts_at: starts, ends_at: ends, reason });
    if (error) throw error;
    revalidatePath('/admin', 'layout');
    return { ok: true, message: 'Bloqueio criado. Agendamentos já existentes nesse período não foram alterados.' };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? 'Preencha datas e horários válidos.' : friendlyError(e) };
  }
}

export async function deleteBlockAction(id: string, _: unknown, __: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction();
    const { error } = await ctx.supabase.from('schedule_blocks').delete().eq('id', uuid.parse(id));
    if (error) throw error;
    revalidatePath('/admin', 'layout');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

// ================================================================ GALERIA

export async function uploadGalleryAction(_: unknown, form: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction({ owner: true });
    const files = form.getAll('images').filter(isFile);
    if (!files.length) return { ok: false, error: 'Escolha ao menos uma foto.' };
    if (files.length > 10) return { ok: false, error: 'Envie no máximo 10 fotos por vez.' };
    const alt = optionalText(160).parse(form.get('alt_text'));
    for (const f of files) {
      const { url, path } = await uploadImage(ctx, f, 'galeria');
      const { error } = await ctx.supabase.from('gallery_images').insert({ image_url: url, storage_path: path, alt_text: alt });
      if (error) throw error;
    }
    refreshSite();
    return { ok: true, message: files.length > 1 ? `${files.length} fotos publicadas.` : 'Foto publicada.' };
  } catch (e) {
    return { ok: false, error: actionError(e) };
  }
}

export async function updateGalleryAction(id: string, _: unknown, form: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction({ owner: true });
    const { error } = await ctx.supabase.from('gallery_images').update({
      alt_text: optionalText(160).parse(form.get('alt_text')),
      display_order: z.coerce.number().int().min(0).max(999).parse(form.get('display_order') || 0),
      is_published: form.get('is_published') === 'on',
    }).eq('id', uuid.parse(id));
    if (error) throw error;
    refreshSite();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function deleteGalleryAction(id: string, _: unknown, __: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction({ owner: true });
    const { data } = await ctx.supabase.from('gallery_images').select('storage_path,image_url').eq('id', uuid.parse(id)).single();
    const { error } = await ctx.supabase.from('gallery_images').delete().eq('id', id);
    if (error) throw error;
    await removeImage(ctx, data?.storage_path ?? data?.image_url);
    refreshSite();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

// ================================================================ CONFIGURAÇÕES

const httpsUrl = (prefix?: RegExp) =>
  optionalText(500).refine((v) => v === null || (/^https:\/\//.test(v) && (!prefix || prefix.test(v))), 'Link inválido (use https://).');

const settingsSchema = z.object({
  business_name: z.string().trim().min(2).max(80),
  tagline: optionalText(120),
  about_text: optionalText(2000),
  whatsapp_number: optionalText(30).transform((v, ctx) => {
    if (!v) return null;
    const n = normalizePhone(v);
    if (!n) {
      ctx.addIssue({ code: 'custom', message: 'WhatsApp inválido. Informe DDD + número.' });
      return z.NEVER;
    }
    return `55${n}`;
  }),
  instagram_url: optionalText(200).transform((v, ctx) => {
    if (!v) return null;
    const handle = v.replace(/^@/, '').trim();
    if (/^[A-Za-z0-9._]{1,30}$/.test(handle)) return `https://instagram.com/${handle}`;
    if (/^https:\/\/(www\.)?instagram\.com\//.test(v)) return v;
    ctx.addIssue({ code: 'custom', message: 'Instagram inválido. Use @usuario ou o link do perfil.' });
    return z.NEVER;
  }),
  address_line: optionalText(200),
  address_details: optionalText(300),
  maps_url: httpsUrl(),
  service_info: optionalText(1000),
  extras: optionalText(1000),
  salon_rules: optionalText(5000),
  booking_instructions: optionalText(1000),
  booking_enabled: z.string().optional().transform((v) => v === 'on'),
  auto_confirm: z.string().optional().transform((v) => v === 'on'),
  slot_interval_minutes: z.coerce.number().int().min(5).max(240),
  buffer_minutes: z.coerce.number().int().min(0).max(240),
  min_advance_hours: z.coerce.number().int().min(0).max(720),
  max_advance_days: z.coerce.number().int().min(1).max(365),
  allow_client_cancel: z.string().optional().transform((v) => v === 'on'),
  cancel_min_hours: z.coerce.number().int().min(0).max(720),
  allow_client_reschedule: z.string().optional().transform((v) => v === 'on'),
  reschedule_min_hours: z.coerce.number().int().min(0).max(720),
  deposit_amount: z.string().optional().transform((v, ctx) => {
    if (!v || !v.trim()) return null;
    const m = moneyField.safeParse(v);
    if (!m.success) {
      ctx.addIssue({ code: 'custom', message: 'Valor do sinal inválido.' });
      return z.NEVER;
    }
    return m.data;
  }),
  pix_key_type: z.enum(['', 'cpf', 'cnpj', 'telefone', 'email', 'aleatoria']).optional().transform((v) => (v ? v : null)),
  pix_key: optionalText(100),
  pix_holder: optionalText(60),
  pix_city: optionalText(40),
}).transform((v, ctx) => {
  if (!v.pix_key) return { ...v, pix_key: null };
  if (!v.pix_key_type) {
    ctx.addIssue({ code: 'custom', path: ['pix_key_type'], message: 'Escolha o tipo da chave Pix.' });
    return z.NEVER;
  }
  const key = normalizePixKey(v.pix_key_type as PixKeyType, v.pix_key);
  if (!key) {
    ctx.addIssue({ code: 'custom', path: ['pix_key'], message: 'Chave Pix inválida para o tipo escolhido.' });
    return z.NEVER;
  }
  return { ...v, pix_key: key };
});

export async function saveSettingsAction(_: unknown, form: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction({ owner: true });
    const raw = Object.fromEntries(Array.from(form.keys()).filter((k) => typeof form.get(k) === 'string').map((k) => [k, form.get(k)]));
    const parsed = settingsSchema.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { ok: false, error: `${issue?.path.join('.') ? `Campo "${LABELS[issue.path.join('.')] ?? issue.path.join('.')}": ` : ''}${issue?.message ?? 'Dados inválidos.'}` };
    }
    const row: Record<string, unknown> = { ...parsed.data };

    const { data: current } = await ctx.supabase.from('settings').select('hero_image_url,about_image_url').eq('id', true).single();
    for (const field of ['hero_image_url', 'about_image_url'] as const) {
      const file = form.get(field);
      if (isFile(file)) row[field] = (await uploadImage(ctx, file, 'site')).url;
      else if (form.get(`${field}_remove`) === '1') row[field] = null;
    }
    const { error } = await ctx.supabase.from('settings').update(row).eq('id', true);
    if (error) throw error;
    for (const field of ['hero_image_url', 'about_image_url'] as const) {
      if (field in row && current?.[field] && current[field] !== row[field]) await removeImage(ctx, current[field]);
    }
    refreshSite();
    return { ok: true, message: 'Configurações salvas.' };
  } catch (e) {
    return { ok: false, error: actionError(e) };
  }
}

const LABELS: Record<string, string> = {
  business_name: 'Nome', whatsapp_number: 'WhatsApp', instagram_url: 'Instagram', maps_url: 'Link do mapa',
  slot_interval_minutes: 'Intervalo da grade', buffer_minutes: 'Intervalo entre atendimentos',
  min_advance_hours: 'Antecedência mínima', max_advance_days: 'Antecedência máxima', deposit_amount: 'Valor do sinal',
  pix_key: 'Chave Pix', pix_key_type: 'Tipo da chave Pix', pix_holder: 'Nome do recebedor', pix_city: 'Cidade',
};
