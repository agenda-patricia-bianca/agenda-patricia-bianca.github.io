import 'server-only';
import { redirect } from 'next/navigation';
import { createSessionClient } from './supabase/server';

export type AdminRole = 'owner' | 'staff';
export type AdminContext = {
  supabase: Awaited<ReturnType<typeof createSessionClient>>;
  userId: string;
  email: string;
  role: AdminRole;
};

/** Retorna o contexto da administradora logada, ou null. Sempre validado no servidor do Supabase. */
export async function getAdmin(): Promise<AdminContext | null> {
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: role, error } = await supabase.rpc('am_i_admin');
  if (error || (role !== 'owner' && role !== 'staff')) return null;
  return { supabase, userId: user.id, email: user.email ?? '', role };
}

/** Para páginas: redireciona para o login se não for administradora. */
export async function requireAdminPage(opts: { owner?: boolean } = {}) {
  const ctx = await getAdmin();
  if (!ctx) redirect('/admin/login');
  if (opts.owner && ctx.role !== 'owner') redirect('/admin?aviso=sem-permissao');
  return ctx;
}

/** Para Server Actions: lança erro se não autorizada (nunca confie só na interface). */
export async function requireAdminAction(opts: { owner?: boolean } = {}) {
  const ctx = await getAdmin();
  if (!ctx) throw new Error('FORBIDDEN');
  if (opts.owner && ctx.role !== 'owner') throw new Error('FORBIDDEN');
  return ctx;
}
