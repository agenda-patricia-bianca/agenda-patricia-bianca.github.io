import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { env } from '@/lib/env';
import { hardenedCookie } from './cookies';

/**
 * Cliente com a sessão da usuária logada (painel). Respeita o RLS:
 * tudo que ele lê/escreve passa pelas políticas do banco.
 */
export async function createSessionClient() {
  const store = await cookies();
  const { SUPABASE_URL, SUPABASE_ANON_KEY } = env();
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, { ...options, ...hardenedCookie }));
        } catch {
          // chamado de um Server Component: o middleware cuida da renovação
        }
      },
    },
  });
}
