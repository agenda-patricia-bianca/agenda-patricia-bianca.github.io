import 'server-only';
import { z } from 'zod';

const schema = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_ANON_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  SITE_URL: z.url().default('http://localhost:3000'),
  RATE_LIMIT_SALT: z.string().min(16),
});

export type Env = z.infer<typeof schema>;
let cached: Env | null = null;

/** Lê e valida as variáveis de ambiente (somente no servidor). */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Variáveis de ambiente ausentes ou inválidas: ${missing}. Veja .env.example.`);
  }
  cached = parsed.data;
  return cached;
}

export function isConfigured(): boolean {
  return schema.safeParse(process.env).success;
}
