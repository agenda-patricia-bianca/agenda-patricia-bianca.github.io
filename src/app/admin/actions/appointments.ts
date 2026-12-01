'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireAdminAction } from '@/lib/auth';
import { friendlyError, type ActionResult } from '@/lib/errors';
import { whatsappAutoEnabled, whatsappConfirmedToClient } from '@/lib/whatsapp';
import { spToISO, spDate } from '@/lib/format';
import { firstError, hhmm, isoDate, moneyField, nameField, optionalText, phoneField, uuid } from '@/lib/validation';

const done = (id?: string, message?: string): ActionResult => {
  revalidatePath('/admin', 'layout');
  if (id) revalidatePath(`/admin/agendamentos/${id}`);
  return { ok: true, message };
};

export async function adminSlots(serviceId: string, date: string, excludeId?: string): Promise<ActionResult<string[]>> {
  try {
    const ctx = await requireAdminAction();
    const { data, error } = await ctx.supabase.rpc('admin_available_slots', {
      p_service_id: uuid.parse(serviceId),
      p_date: isoDate.parse(date),
      p_exclude: excludeId ? uuid.parse(excludeId) : null,
    });
    if (error) throw error;
    return { ok: true, data: ((data ?? []) as { slot_start: string }[]).map((r) => new Date(r.slot_start).toISOString()) };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/** Horário escolhido: ou um slot ISO da lista, ou data + hora digitada (encaixe). */
function resolveStart(form: FormData) {
  const slot = String(form.get('slot') ?? '');
  if (slot) return z.iso.datetime({ offset: true }).parse(slot);
  const date = isoDate.parse(form.get('date'));
  const time = hhmm.parse(form.get('time'));
  return spToISO(date, time);
}

const createSchema = z.object({
  serviceId: uuid,
  clientId: z.union([uuid, z.literal('')]).transform((v) => v || null),
  name: z.string().optional(),
  phone: z.string().optional(),
  price: z.string().optional(),
  confirmed: z.string().optional(),
  ignoreRules: z.string().optional(),
  notes: optionalText(2000),
});

export async function createAppointmentAction(_: unknown, form: FormData): Promise<ActionResult> {
  let id: string;
  try {
    const ctx = await requireAdminAction();
    const parsed = createSchema.safeParse(Object.fromEntries(form));
    if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
    const v = parsed.data;
    let name: string | null = null;
    let phone: string | null = null;
    if (!v.clientId) {
      const n = nameField.safeParse(v.name ?? '');
      const p = phoneField.safeParse(v.phone ?? '');
      if (!n.success) return { ok: false, error: firstError(n.error) };
      if (!p.success) return { ok: false, error: firstError(p.error) };
      name = n.data;
      phone = p.data;
    }
    let price: number | null = null;
    if (v.price && v.price.trim()) {
      if (ctx.role !== 'owner') return { ok: false, error: 'Somente a proprietária altera valores.' };
      const m = moneyField.safeParse(v.price);
      if (!m.success) return { ok: false, error: firstError(m.error) };
      price = m.data;
    }
    let startsAt: string;
    try {
      startsAt = resolveStart(form);
    } catch {
      return { ok: false, error: 'Escolha um horário (ou informe data e hora do encaixe).' };
    }
    const { data, error } = await ctx.supabase.rpc('admin_create_appointment', {
      p_service_id: v.serviceId,
      p_starts_at: startsAt,
      p_client_id: v.clientId,
      p_name: name,
      p_phone: phone,
      p_total_price: price,
      p_confirmed: v.confirmed === 'on',
      p_internal_notes: v.notes,
      p_ignore_rules: v.ignoreRules === 'on',
    });
    if (error) throw error;
    id = data as string;
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
  revalidatePath('/admin', 'layout');
  redirect(`/admin/agendamentos/${id}?criado=1`);
}

const STATUS = z.enum(['pending', 'confirmed', 'completed', 'cancelled', 'no_show']);

export async function setStatusAction(id: string, _: unknown, form: FormData): Promise<ActionResult> {
  let whatsResult: 'ok' | 'falhou' | null = null;
  try {
    const ctx = await requireAdminAction();
    const status = STATUS.parse(form.get('status'));
    const reason = optionalText(300).parse(form.get('reason'));
    const { error } = await ctx.supabase.rpc('admin_set_status', { p_id: uuid.parse(id), p_status: status, p_reason: reason });
    if (error) throw error;

    // Confirmou: avisa a cliente automaticamente pelo WhatsApp (se a API estiver configurada).
    if (status === 'confirmed' && whatsappAutoEnabled()) {
      const { data } = await ctx.supabase.from('appointments')
        .select('code,service_name,starts_at,public_token,booked_name,clients(name,phone)')
        .eq('id', id).maybeSingle();
      const a = data as unknown as {
        code: string; service_name: string; starts_at: string; public_token: string | null; booked_name: string;
        clients: { name: string; phone: string | null } | null;
      } | null;
      const sent = a
        ? await whatsappConfirmedToClient({
            firstName: (a.clients?.name ?? a.booked_name).split(' ')[0], phone: a.clients?.phone ?? null,
            serviceName: a.service_name, startsAt: a.starts_at, code: a.code, token: a.public_token,
          })
        : false;
      whatsResult = sent ? 'ok' : 'falhou';
    }
    if (!whatsResult) return done(id);
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
  // Fora do try: redirect() funciona lançando uma exceção interna do Next.
  revalidatePath('/admin', 'layout');
  redirect(`/admin/agendamentos/${id}?whats=${whatsResult}`);
}

export async function rescheduleAction(id: string, _: unknown, form: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction();
    let startsAt: string;
    try {
      startsAt = resolveStart(form);
    } catch {
      return { ok: false, error: 'Escolha o novo horário.' };
    }
    const { error } = await ctx.supabase.rpc('admin_reschedule', {
      p_id: uuid.parse(id), p_new_start: startsAt, p_ignore_rules: form.get('ignoreRules') === 'on',
    });
    if (error) throw error;
    return done(id, 'Horário remarcado.');
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function updateAppointmentAction(id: string, _: unknown, form: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction();
    const notes = optionalText(2000).parse(form.get('internal_notes'));
    let price: number | null = null;
    const raw = String(form.get('total_price') ?? '').trim();
    if (raw && ctx.role === 'owner') {
      const m = moneyField.safeParse(raw);
      if (!m.success) return { ok: false, error: firstError(m.error) };
      price = m.data;
    }
    const { error } = await ctx.supabase.rpc('admin_update_appointment', {
      p_id: uuid.parse(id), p_total_price: price, p_internal_notes: notes,
    });
    if (error) throw error;
    return done(id);
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

// ---------------------------------------------------------------- pagamentos

const paymentSchema = z.object({
  amount: moneyField.refine((v) => v > 0, 'Informe um valor maior que zero.'),
  paid_on: isoDate,
  method: z.enum(['pix', 'dinheiro', 'cartao', 'outro'], { message: 'Escolha a forma de pagamento.' }),
  notes: optionalText(300),
  authorize: z.string().optional(),
  override_reason: optionalText(300),
});

export async function registerPaymentAction(appointmentId: string, _: unknown, form: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction({ owner: true });
    const parsed = paymentSchema.safeParse(Object.fromEntries(form));
    if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
    const v = parsed.data;
    if (v.paid_on > spDate()) return { ok: false, error: 'A data do recebimento não pode estar no futuro.' };
    const { error } = await ctx.supabase.rpc('admin_register_payment', {
      p_appointment_id: uuid.parse(appointmentId),
      p_amount: v.amount,
      p_paid_on: v.paid_on,
      p_method: v.method,
      p_notes: v.notes,
      p_authorize_overpayment: v.authorize === 'on',
      p_override_reason: v.override_reason,
    });
    if (error) throw error;
    return done(appointmentId, 'Pagamento registrado.');
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function voidPaymentAction(appointmentId: string, paymentId: string, _: unknown, form: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction({ owner: true });
    const reason = z.string().trim().min(5, 'Informe o motivo do estorno (mínimo 5 caracteres).').max(300).safeParse(form.get('reason') ?? '');
    if (!reason.success) return { ok: false, error: firstError(reason.error) };
    const { error } = await ctx.supabase.rpc('admin_void_payment', { p_payment_id: uuid.parse(paymentId), p_reason: reason.data });
    if (error) throw error;
    return done(appointmentId, 'Pagamento estornado.');
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/** Conferência do Pix do sinal: caiu → registra o pagamento e confirma; não caiu → continua pendente. */
export async function pixCheckAction(id: string, _: unknown, form: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction({ owner: true });
    const received = z.enum(['sim', 'nao']).parse(form.get('recebido')) === 'sim';
    const { error } = await ctx.supabase.rpc('admin_pix_check', { p_id: uuid.parse(id), p_received: received });
    if (error) throw error;
    return done(id, received ? 'Pix recebido: pagamento registrado e horário confirmado.' : 'Marcado como não recebido. O horário continua pendente.');
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}
