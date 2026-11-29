import { z } from 'zod';
import { normalizePhone, parseMoney } from './format';

export const uuid = z.uuid({ message: 'Identificador inválido.' });
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida.');
export const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida.');

export const nameField = z
  .string()
  .transform((s) => s.replace(/\s+/g, ' ').trim())
  .pipe(z.string().min(2, 'Informe o nome (mínimo de 2 letras).').max(80, 'Nome muito longo.'));

export const phoneField = z
  .string()
  .transform((s, ctx) => {
    const n = normalizePhone(s);
    if (!n) {
      ctx.addIssue({ code: 'custom', message: 'Informe um telefone válido com DDD.' });
      return z.NEVER;
    }
    return n;
  });

export const optionalText = (max: number) =>
  z
    .string()
    .optional()
    .nullable()
    .transform((s) => (s ?? '').trim())
    .pipe(z.string().max(max, `Máximo de ${max} caracteres.`))
    .transform((s) => s || null);

export const moneyField = z.string().transform((s, ctx) => {
  const v = parseMoney(s);
  if (v === null || v < 0 || v > 100000) {
    ctx.addIssue({ code: 'custom', message: 'Valor inválido. Use o formato 100,00.' });
    return z.NEVER;
  }
  return v;
});

export const bookingSchema = z.object({
  serviceId: uuid,
  startsAt: z.iso.datetime({ offset: true, message: 'Horário inválido.' }),
  name: nameField,
  phone: phoneField,
  notes: optionalText(500),
  consent: z.literal(true, { message: 'Para continuar, confirme o uso dos dados para o agendamento.' }),
});
export type BookingInput = z.input<typeof bookingSchema>;

export const loginSchema = z.object({
  email: z.email('E-mail inválido.').max(200).transform((s) => s.toLowerCase().trim()),
  password: z.string().min(8, 'Senha inválida.').max(200),
});

export function firstError(err: z.ZodError) {
  return err.issues[0]?.message ?? 'Dados inválidos.';
}
