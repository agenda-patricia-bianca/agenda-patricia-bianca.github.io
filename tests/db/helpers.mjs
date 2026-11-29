// Utilitários para testar o banco num Postgres real (com o shim do Supabase).
// Uso: DATABASE_URL=postgres://postgres@/patricia?host=/tmp npm run test:db
import pg from 'pg';

export const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://postgres@localhost/patricia?host=/tmp';
export const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 10 });

export const OWNER = { id: '00000000-0000-4000-8000-000000000001', email: 'patricia@example.com' };
export const STAFF = { id: '00000000-0000-4000-8000-000000000002', email: 'assistente@example.com' };
export const STRANGER = { id: '00000000-0000-4000-8000-000000000003', email: 'intrusa@example.com' };

/** Executa fn numa transação com o papel e JWT indicados. */
export async function as(role, user, fn, client) {
  const c = client ?? (await pool.connect());
  try {
    await c.query('begin');
    await c.query(`set local role ${role}`);
    const claims = user ? JSON.stringify({ sub: user.id, email: user.email, role }) : '';
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
    const out = await fn(c);
    await c.query('commit');
    return out;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    if (!client) c.release();
  }
}
export const asService = (fn, c) => as('service_role', null, fn, c);
export const asAnon = (fn, c) => as('anon', null, fn, c);
export const asUser = (user, fn, c) => as('authenticated', user, fn, c);

export async function sql(text, params) {
  return (await pool.query(text, params)).rows;
}

/** Data (yyyy-mm-dd) em São Paulo daqui a N dias. */
export function spDate(daysAhead) {
  const d = new Date(Date.now() + daysAhead * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d);
}
/** Instante ISO para uma data + hora local de São Paulo (UTC-3, sem horário de verão). */
export const spInstant = (date, hhmm) => new Date(`${date}T${hhmm}:00-03:00`).toISOString();
export const spTime = (ts) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date(ts));

export async function resetData() {
  await pool.query(`
    truncate public.payments, public.appointments, public.clients, public.services,
             public.business_hours, public.schedule_blocks, public.gallery_images,
             public.audit_log, public.admin_users, private.rate_limits cascade;
    delete from auth.users;
    update public.settings set booking_enabled = true, auto_confirm = false, slot_interval_minutes = 30,
      buffer_minutes = 15, min_advance_hours = 12, max_advance_days = 60, allow_client_cancel = true,
      cancel_min_hours = 24, allow_client_reschedule = true, reschedule_min_hours = 24;
  `);
  await pool.query(`insert into auth.users (id, email) values ($1,$2),($3,$4),($5,$6)`,
    [OWNER.id, OWNER.email, STAFF.id, STAFF.email, STRANGER.id, STRANGER.email]);
  await pool.query(`insert into public.admin_users (user_id, role) values ($1,'owner'),($2,'staff')`, [OWNER.id, STAFF.id]);
  // Funcionamento de teste: todos os dias 09:00–18:00
  await pool.query(`insert into public.business_hours (weekday, start_time, end_time)
                    select d, '09:00', '18:00' from generate_series(0,6) d`);
  const [a] = await sql(`insert into public.services (name, price, duration_minutes) values ('Serviço A', 100, 60) returning id`);
  const [b] = await sql(`insert into public.services (name, price, duration_minutes) values ('Serviço B', 150, 120) returning id`);
  return { serviceA: a.id, serviceB: b.id };
}

export async function slots(serviceId, date) {
  return asService(async (c) =>
    (await c.query('select slot_start from public.get_available_slots($1,$2)', [serviceId, date])).rows.map((r) =>
      spTime(r.slot_start)));
}

export async function book(serviceId, startsAt, { name = 'Maria Teste', phone = '11987654321', notes = null } = {}, client) {
  return asService(async (c) =>
    (await c.query('select public.create_booking($1,$2,$3,$4,$5,true) as r', [serviceId, startsAt, name, phone, notes])).rows[0].r,
  client);
}

export async function expectError(promise, pattern) {
  try {
    await promise;
  } catch (e) {
    if (pattern && !pattern.test(`${e.message} ${e.code}`)) throw new Error(`Erro inesperado: ${e.message} (${e.code})`);
    return e;
  }
  throw new Error(`Era esperado erro ${pattern}`);
}
