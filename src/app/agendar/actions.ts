'use server';
import { z } from 'zod';
import { after } from 'next/server';
import { serviceClient } from '@/lib/supabase/service';
import { getActiveServices, getSettings } from '@/lib/public-data';
import { notifyNewBooking, notifyPixReported } from '@/lib/notify';
import { whatsappConfirmedToClient, whatsappNewBookingToOwner } from '@/lib/whatsapp';
import { allow, hashKey, requesterKey } from '@/lib/rate-limit';
import { bookingSchema, firstError, isoDate, uuid } from '@/lib/validation';
import { friendlyError, type ActionResult } from '@/lib/errors';
import { spDate } from '@/lib/format';

export type DayAvailability = { day: string; slots: number };

async function guard(bucket: string, limit: number, windowSeconds: number) {
  const key = await requesterKey();
  if (!(await allow(bucket, key, limit, windowSeconds))) throw new Error('RATE_LIMITED');
}

export async function fetchAvailableDays(serviceId: string): Promise<ActionResult<DayAvailability[]>> {
  try {
    const id = uuid.parse(serviceId);
    await guard('days', 120, 600);
    const settings = await getSettings();
    const { data, error } = await serviceClient().rpc('get_available_days', {
      p_service_id: id,
      p_from: spDate(),
      p_days: Math.min(settings.max_advance_days + 1, 120),
    });
    if (error) throw error;
    return { ok: true, data: (data ?? []) as DayAvailability[] };
  } catch (e) {
    return { ok: false, error: friendlyError(e, 'Não foi possível carregar as datas.') };
  }
}

export async function fetchSlots(serviceId: string, date: string): Promise<ActionResult<string[]>> {
  try {
    const id = uuid.parse(serviceId);
    const d = isoDate.parse(date);
    await guard('slots', 240, 600);
    const { data, error } = await serviceClient().rpc('get_available_slots', { p_service_id: id, p_date: d });
    if (error) throw error;
    return { ok: true, data: ((data ?? []) as { slot_start: string }[]).map((r) => new Date(r.slot_start).toISOString()) };
  } catch (e) {
    return { ok: false, error: friendlyError(e, 'Não foi possível carregar os horários.') };
  }
}

export async function submitBooking(raw: unknown): Promise<ActionResult<{ token: string; code: string }>> {
  // Campo-isca: robôs preenchem, pessoas não veem.
  if (raw && typeof raw === 'object' && (raw as { website?: string }).website) {
    return { ok: false, error: 'Não foi possível concluir.' };
  }
  const parsed = bookingSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const input = parsed.data;
  try {
    await guard('booking', 8, 3600);
    if (!(await allow('booking-phone', hashKey(input.phone), 5, 3600))) throw new Error('RATE_LIMITED');
    const { data, error } = await serviceClient().rpc('create_booking', {
      p_service_id: input.serviceId,
      p_starts_at: input.startsAt,
      p_name: input.name,
      p_phone: input.phone,
      p_notes: input.notes,
      p_consent: input.consent,
    });
    if (error) throw error;
    const r = data as { token: string; code: string };
    // Aviso por e-mail para a proprietária, depois de responder à cliente (não atrasa nem quebra o agendamento).
    after(async () => {
      try {
        const [settings, services] = await Promise.all([getSettings(), getActiveServices()]);
        const service = services.find((s) => s.id === input.serviceId) ?? null;
        const serviceName = service?.name ?? 'Procedimento';
        await Promise.all([
          notifyNewBooking({
            code: r.code, name: input.name, phone: input.phone, notes: input.notes, startsAt: input.startsAt,
            autoConfirmed: settings.auto_confirm, service, deposit: settings.deposit_amount,
            pixDeposit: settings.pix_key && Number(settings.deposit_amount) > 0
              ? String(Math.min(Number(settings.deposit_amount), Number(service?.price ?? Infinity)))
              : null,
          }),
          whatsappNewBookingToOwner({ name: input.name, phone: input.phone, serviceName, startsAt: input.startsAt, code: r.code }),
          // Com confirmação automática ligada, a cliente já recebe a confirmação.
          settings.auto_confirm
            ? whatsappConfirmedToClient({
                firstName: input.name.split(' ')[0], phone: input.phone, serviceName,
                startsAt: input.startsAt, code: r.code, token: r.token,
              })
            : Promise.resolve(false),
        ]);
      } catch {
        console.error('[aviso] falha ao preparar o e-mail de novo agendamento');
      }
    });
    return { ok: true, data: { token: r.token, code: r.code } };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

const tokenSchema = z.uuid();

export async function cancelBookingAction(token: string, reason: string | null): Promise<ActionResult> {
  try {
    const t = tokenSchema.parse(token);
    await guard('manage', 30, 3600);
    const { error } = await serviceClient().rpc('cancel_booking', {
      p_token: t,
      p_reason: reason ? String(reason).slice(0, 300) : null,
    });
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function rescheduleBookingAction(token: string, startsAt: string): Promise<ActionResult> {
  try {
    const t = tokenSchema.parse(token);
    const s = z.iso.datetime({ offset: true }).parse(startsAt);
    await guard('manage', 30, 3600);
    const { error } = await serviceClient().rpc('reschedule_booking', { p_token: t, p_new_start: s });
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/** Cliente avisa que fez o Pix do sinal: marca no agendamento e avisa a profissional por e-mail. */
export async function reportPixAction(token: string): Promise<ActionResult> {
  try {
    const t = tokenSchema.parse(token);
    await guard('pix', 10, 3600);
    const { data, error } = await serviceClient().rpc('report_pix', { p_token: t });
    if (error) throw error;
    const r = data as {
      id: string; new: boolean; code?: string; name?: string; phone?: string | null;
      service_name?: string; starts_at?: string; amount?: string | number; again?: boolean | null;
    };
    if (r.new && r.code && r.name && r.service_name && r.starts_at) {
      const info = {
        id: r.id, code: r.code, name: r.name, phone: r.phone ?? null, serviceName: r.service_name,
        startsAt: r.starts_at, amount: String(r.amount ?? 0), again: !!r.again,
      };
      after(() => notifyPixReported(info));
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}
