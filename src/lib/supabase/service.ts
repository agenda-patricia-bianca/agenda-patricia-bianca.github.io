import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '@/lib/env';

let client: SupabaseClient | null = null;

/**
 * Cliente de serviço — SOMENTE no servidor. Usado para:
 *  - ler conteúdo público do site (serviços ativos, galeria, configurações);
 *  - chamar as funções do fluxo de agendamento (que validam tudo no banco).
 * Nunca usar para operações do painel: essas usam a sessão da usuária + RLS.
 */
export function serviceClient(): SupabaseClient {
  if (client) return client;
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = env();
  client = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  });
  return client;
}
