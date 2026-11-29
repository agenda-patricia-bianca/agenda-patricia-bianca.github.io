'use server';
import { redirect } from 'next/navigation';
import { createSessionClient } from '@/lib/supabase/server';
import { allow, hashKey, requesterKey } from '@/lib/rate-limit';
import { firstError, loginSchema } from '@/lib/validation';
import type { ActionResult } from '@/lib/errors';

const GENERIC = 'E-mail ou senha incorretos.';

export async function loginAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = loginSchema.safeParse({ email: form.get('email'), password: form.get('password') });
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { email, password } = parsed.data;

  // Proteção contra força bruta: por IP e por e-mail.
  const ipOk = await allow('login-ip', await requesterKey(), 10, 900);
  const emailOk = await allow('login-email', hashKey(email), 5, 900);
  if (!ipOk || !emailOk) {
    return { ok: false, error: 'Muitas tentativas. Aguarde 15 minutos e tente novamente.' };
  }

  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, error: GENERIC };

  const { data: role } = await supabase.rpc('am_i_admin');
  if (role !== 'owner' && role !== 'staff') {
    await supabase.auth.signOut();
    return { ok: false, error: GENERIC }; // não revela que a conta existe
  }
  redirect('/admin');
}

export async function logoutAction() {
  const supabase = await createSessionClient();
  await supabase.auth.signOut();
  redirect('/admin/login');
}
