import 'server-only';
import { createHash } from 'node:crypto';
import { headers } from 'next/headers';
import { env } from './env';
import { serviceClient } from './supabase/service';

/** IP da requisição, anonimizado com hash + sal (não guardamos IPs em texto puro). */
export async function requesterKey() {
  const h = await headers();
  const ip = h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  return createHash('sha256').update(`${env().RATE_LIMIT_SALT}:${ip}`).digest('hex').slice(0, 32);
}

export function hashKey(value: string) {
  return createHash('sha256').update(`${env().RATE_LIMIT_SALT}:${value}`).digest('hex').slice(0, 32);
}

/** true = pode seguir; false = estourou o limite. Em caso de falha do banco, nega (fail closed). */
export async function allow(bucket: string, key: string, limit: number, windowSeconds: number) {
  const { data, error } = await serviceClient().rpc('check_rate_limit', {
    p_key: `${bucket}:${key}`,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) return false;
  return data === true;
}
