// Testes dos fluxos principais direto no Postgres (regras, RLS e concorrência).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  pool, sql, as, asService, asAnon, asUser, OWNER, STAFF, STRANGER,
  resetData, spDate, spInstant, slots, book, expectError,
} from './helpers.mjs';

let S; // ids de serviços
const D = spDate(10); // data de teste: daqui a 10 dias

before(async () => { await pool.query('select 1'); });
beforeEach(async () => { S = await resetData(); });
after(async () => { await pool.end(); });

// ---------------------------------------------------------------------------
test('cliente agenda: horário some da lista considerando duração + intervalo', async () => {
  const before = await slots(S.serviceA, D);
  assert.equal(before[0], '09:00');
  assert.equal(before.at(-1), '17:00'); // 60 min precisam caber até 18:00

  const r = await book(S.serviceA, spInstant(D, '09:00'));
  assert.match(r.code, /^PB-[A-Z0-9]{6}$/);
  assert.equal(r.status, 'pending'); // padrão: precisa de aprovação

  const after = await slots(S.serviceA, D);
  // ocupado de 09:00 até 10:15 (60 min + 15 de intervalo)
  for (const t of ['09:00', '09:30', '10:00']) assert.ok(!after.includes(t), `${t} deveria estar ocupado`);
  assert.ok(after.includes('10:30'));
  // serviço de 120 min que começaria 08:... não existe; começa 10:30? [10:30,12:45) livre
  assert.ok((await slots(S.serviceB, D)).includes('10:30'));
});

test('tela de confirmação: token devolve só dados da própria cliente, sem telefone', async () => {
  const r = await book(S.serviceA, spInstant(D, '11:00'), { name: 'Ana Paula Souza', phone: '(11) 91234-5678' });
  const info = await asService(async (c) => (await c.query('select public.get_booking($1) as b', [r.token])).rows[0].b);
  assert.equal(info.name, 'Ana');
  assert.equal(info.service_name, 'Serviço A');
  assert.equal(Number(info.total_price), 100);
  assert.equal(info.code, r.code);
  assert.ok(!JSON.stringify(info).includes('91234'));
  assert.equal(info.can_cancel, true);
  const none = await asService(async (c) =>
    (await c.query('select public.get_booking($1) as b', ['5f0c3c9e-0000-4000-8000-000000000000'])).rows[0].b);
  assert.equal(none, null);
});

test('cliente repetida não duplica cadastro (telefone normalizado)', async () => {
  await book(S.serviceA, spInstant(D, '09:00'), { phone: '11987654321' });
  await book(S.serviceA, spInstant(D, '13:00'), { phone: '+55 (11) 98765-4321', name: 'Maria T.' });
  const rows = await sql('select count(*)::int n from public.clients');
  assert.equal(rows[0].n, 1);
});

test('duas clientes tentando o MESMO horário ao mesmo tempo: só uma consegue', async () => {
  const c1 = await pool.connect();
  const c2 = await pool.connect();
  try {
    const at = spInstant(D, '14:00');
    const results = await Promise.allSettled([
      book(S.serviceA, at, { name: 'Cliente Um', phone: '11911111111' }, c1),
      book(S.serviceA, at, { name: 'Cliente Dois', phone: '11922222222' }, c2),
    ]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const fail = results.filter((r) => r.status === 'rejected');
    assert.equal(ok.length, 1);
    assert.equal(fail.length, 1);
    assert.match(fail[0].reason.message, /SLOT_UNAVAILABLE/);
  } finally { c1.release(); c2.release(); }
  const n = await sql(`select count(*)::int n from public.appointments where status <> 'cancelled'`);
  assert.equal(n[0].n, 1);
});

test('horários sobrepostos (não idênticos) em paralelo: também barrados', async () => {
  const conns = await Promise.all(Array.from({ length: 6 }, () => pool.connect()));
  try {
    const times = ['14:00', '14:30', '15:00', '14:00', '14:30', '15:00'];
    const results = await Promise.allSettled(conns.map((c, i) =>
      book(S.serviceB, spInstant(D, times[i]), { name: `Cliente ${i}`, phone: `119333333${10 + i}` }, c)));
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  } finally { conns.forEach((c) => c.release()); }
});

test('horário enviado fora da grade, bloqueado ou no passado é recusado', async () => {
  await expectError(book(S.serviceA, spInstant(D, '09:10')), /SLOT_UNAVAILABLE/);
  await expectError(book(S.serviceA, spInstant(D, '17:30')), /SLOT_UNAVAILABLE/); // não cabe até 18h
  await expectError(book(S.serviceA, spInstant(spDate(-1), '10:00')), /SLOT_UNAVAILABLE/);
  await sql(`insert into public.schedule_blocks (starts_at, ends_at, reason) values ($1,$2,'Férias')`,
    [spInstant(D, '12:00'), spInstant(D, '16:00')]);
  const free = await slots(S.serviceA, D);
  assert.ok(free.includes('11:00') && !free.includes('11:30') && !free.includes('15:30') && free.includes('16:00'));
  await expectError(book(S.serviceA, spInstant(D, '13:00')), /SLOT_UNAVAILABLE/);
});

test('antecedência mínima e máxima são respeitadas', async () => {
  await sql('update public.settings set min_advance_hours = 24*20');
  assert.deepEqual(await slots(S.serviceA, D), []);
  await sql('update public.settings set min_advance_hours = 0, max_advance_days = 5');
  assert.deepEqual(await slots(S.serviceA, D), []);
});

test('validações do backend (nome, telefone, consentimento, serviço inativo)', async () => {
  await expectError(book(S.serviceA, spInstant(D, '09:00'), { phone: '123' }), /INVALID_PHONE/);
  await expectError(book(S.serviceA, spInstant(D, '09:00'), { name: 'A' }), /INVALID_NAME/);
  await expectError(asService((c) => c.query(
    'select public.create_booking($1,$2,$3,$4,null,false)', [S.serviceA, spInstant(D, '09:00'), 'Maria', '11987654321'])),
  /CONSENT_REQUIRED/);
  await sql('update public.services set is_active = false where id = $1', [S.serviceA]);
  await expectError(book(S.serviceA, spInstant(D, '09:00')), /SERVICE_UNAVAILABLE/);
});

test('confirmação automática quando configurada', async () => {
  await sql('update public.settings set auto_confirm = true');
  const r = await book(S.serviceA, spInstant(D, '09:00'));
  assert.equal(r.status, 'confirmed');
});

// ---------------------------------------------------------------------------
test('proprietária confirma agendamento (status) sem mexer no financeiro', async () => {
  const r = await book(S.serviceA, spInstant(D, '09:00'));
  const [{ id }] = await sql('select id from public.appointments where code = $1', [r.code]);
  await asUser(OWNER, (c) => c.query(`select public.admin_set_status($1,'confirmed',null)`, [id]));
  const [a] = await sql('select status, payment_status, confirmed_at from public.appointments where id=$1', [id]);
  assert.equal(a.status, 'confirmed');
  assert.equal(a.payment_status, 'pending'); // confirmado e ainda sem pagamento
  assert.ok(a.confirmed_at);
  const log = await sql(`select * from public.audit_log where action='status_change' and entity_id=$1`, [id]);
  assert.equal(log[0].actor_email, OWNER.email);
});

test('pagamento parcial, integral, excedente bloqueado e estorno', async () => {
  const r = await book(S.serviceA, spInstant(D, '09:00'));
  const [{ id }] = await sql('select id from public.appointments where code = $1', [r.code]);
  const pay = (amount, extra = []) => asUser(OWNER, (c) => c.query(
    `select public.admin_register_payment($1,$2,current_date,'pix','sinal',$3,$4) as id`,
    [id, amount, extra[0] ?? false, extra[1] ?? null]));
  const state = async () => (await sql('select amount_paid::float paid, total_price::float total, payment_status from public.appointments where id=$1', [id]))[0];

  await pay(40);
  assert.deepEqual(await state(), { paid: 40, total: 100, payment_status: 'partial' });

  await expectError(pay(70), /OVERPAYMENT/); // 40 + 70 > 100
  assert.equal((await state()).paid, 40);

  await pay(60);
  assert.deepEqual(await state(), { paid: 100, total: 100, payment_status: 'paid' });

  await expectError(pay(10), /OVERPAYMENT/);
  await expectError(pay(10, [true, '']), /OVERRIDE_REASON_REQUIRED/);
  await pay(10, [true, 'Gorjeta registrada a pedido da cliente']);
  assert.equal((await state()).paid, 110);
  const auth = await sql(`select * from public.audit_log where action = 'overpayment_authorized'`);
  assert.equal(auth.length, 1);

  // estorno do excedente
  const [{ id: pid }] = await sql('select id from public.payments where overpayment_authorized');
  await asUser(OWNER, (c) => c.query(`select public.admin_void_payment($1,'Lançado por engano')`, [pid]));
  assert.equal((await state()).paid, 100);
  await expectError(asUser(OWNER, (c) => c.query(`select public.admin_void_payment($1,'de novo!')`, [pid])), /ALREADY_VOIDED/);

  // não dá para baixar o total abaixo do pago
  await expectError(asUser(OWNER, (c) => c.query('select public.admin_update_appointment($1, 80, null)', [id])), /TOTAL_BELOW_PAID/);
  // pagamento não pode ser apagado nem alterado
  await expectError(pool.query('delete from public.payments'), /DELETE_NOT_ALLOWED/);
  await expectError(pool.query('update public.payments set amount = 1'), /PAYMENT_ALREADY_VOIDED|PAYMENT_IMMUTABLE/);
  // histórico completo
  const hist = await asUser(OWNER, async (c) => (await c.query('select amount::float from public.payments where appointment_id=$1 order by created_at', [id])).rows);
  assert.deepEqual(hist.map((h) => h.amount), [40, 60, 10]);
});

test('pagamentos simultâneos não estouram o total', async () => {
  const r = await book(S.serviceA, spInstant(D, '09:00'));
  const [{ id }] = await sql('select id from public.appointments where code = $1', [r.code]);
  const conns = await Promise.all([pool.connect(), pool.connect()]);
  try {
    const res = await Promise.allSettled(conns.map((c) => asUser(OWNER, (cc) => cc.query(
      `select public.admin_register_payment($1, 70, current_date, 'pix', null)`, [id]), c)));
    assert.equal(res.filter((x) => x.status === 'fulfilled').length, 1);
  } finally { conns.forEach((c) => c.release()); }
  assert.equal(Number((await sql('select amount_paid from public.appointments where id=$1', [id]))[0].amount_paid), 70);
});

test('equipe (staff) não registra pagamento nem vê financeiro', async () => {
  const r = await book(S.serviceA, spInstant(D, '09:00'));
  const [{ id }] = await sql('select id from public.appointments where code = $1', [r.code]);
  await expectError(asUser(STAFF, (c) => c.query(`select public.admin_register_payment($1, 10, current_date, 'pix', null)`, [id])), /FORBIDDEN/);
  const d = await asUser(STAFF, async (c) => (await c.query(`select public.admin_dashboard(current_date, current_date + 30) d`)).rows[0].d);
  assert.equal(d.received, null);
  assert.equal(d.appointments_count, 1);
  // mas pode confirmar
  await asUser(STAFF, (c) => c.query(`select public.admin_set_status($1,'confirmed')`, [id]));
});

// ---------------------------------------------------------------------------
test('cancelamento e remarcação pela cliente (link do agendamento)', async () => {
  const r = await book(S.serviceA, spInstant(D, '09:00'));
  const re = await asService(async (c) =>
    (await c.query('select public.reschedule_booking($1,$2) b', [r.token, spInstant(D, '15:00')])).rows[0].b);
  assert.equal(new Date(re.starts_at).toISOString(), spInstant(D, '15:00'));
  assert.ok((await slots(S.serviceA, D)).includes('09:00')); // liberou o antigo

  // outra cliente não consegue o horário novo
  await expectError(book(S.serviceA, spInstant(D, '15:00'), { phone: '11900000000' }), /SLOT_UNAVAILABLE/);

  const c = await asService(async (cl) => (await cl.query(`select public.cancel_booking($1,'imprevisto') b`, [r.token])).rows[0].b);
  assert.equal(c.status, 'cancelled');
  assert.ok((await slots(S.serviceA, D)).includes('15:00')); // liberou
  await expectError(asService((cl) => cl.query('select public.cancel_booking($1)', [r.token])), /CANCEL_NOT_ALLOWED/);
});

test('regras de prazo para cancelar/remarcar', async () => {
  await sql('update public.settings set min_advance_hours = 0');
  const r = await book(S.serviceA, spInstant(spDate(1), '17:00'));
  await sql('update public.settings set cancel_min_hours = 24*5, reschedule_min_hours = 24*5');
  await expectError(asService((c) => c.query('select public.cancel_booking($1)', [r.token])), /CANCEL_TOO_LATE/);
  await expectError(asService((c) => c.query('select public.reschedule_booking($1,$2)', [r.token, spInstant(D, '10:00')])), /RESCHEDULE_TOO_LATE/);
  await sql('update public.settings set allow_client_cancel = false');
  await expectError(asService((c) => c.query('select public.cancel_booking($1)', [r.token])), /CANCEL_NOT_ALLOWED/);
});

test('proprietária cancela, remarca e cadastra manualmente (encaixe)', async () => {
  const r = await book(S.serviceA, spInstant(D, '09:00'));
  const [{ id }] = await sql('select id from public.appointments where code = $1', [r.code]);
  await asUser(OWNER, (c) => c.query('select public.admin_reschedule($1,$2,false)', [id, spInstant(D, '10:00')]));
  await expectError(asUser(OWNER, (c) => c.query('select public.admin_reschedule($1,$2,false)', [id, spInstant(D, '10:10')])), /SLOT_UNAVAILABLE/);

  // encaixe fora da grade, fora do horário de funcionamento
  const manual = await asUser(OWNER, async (c) => (await c.query(
    `select public.admin_create_appointment($1,$2,null,'Joana Lima','11955554444',120,true,'Cliente antiga',true) id`,
    [S.serviceA, spInstant(D, '19:10')])).rows[0].id);
  const [m] = await sql('select status, total_price::float, source from public.appointments where id=$1', [manual]);
  assert.deepEqual(m, { status: 'confirmed', total_price: 120, source: 'admin' });
  // mesmo encaixe não pode sobrepor ninguém
  await expectError(asUser(OWNER, (c) => c.query(
    `select public.admin_create_appointment($1,$2,null,'Outra','11955554445',null,true,null,true)`,
    [S.serviceA, spInstant(D, '10:30')])), /SLOT_UNAVAILABLE/);

  await asUser(OWNER, (c) => c.query(`select public.admin_set_status($1,'cancelled','cliente pediu')`, [id]));
  const [a] = await sql('select status, cancelled_by from public.appointments where id=$1', [id]);
  assert.deepEqual(a, { status: 'cancelled', cancelled_by: 'admin' });
  // horário liberado é ocupado por outra; reativar o cancelado deve falhar
  await book(S.serviceA, spInstant(D, '10:00'), { phone: '11977776666' });
  await expectError(asUser(OWNER, (c) => c.query(`select public.admin_set_status($1,'confirmed')`, [id])), /SLOT_UNAVAILABLE/);
});

// ---------------------------------------------------------------------------
test('acesso não autorizado: anon não lê nem executa nada', async () => {
  for (const t of ['clients', 'appointments', 'payments', 'services', 'settings', 'audit_log', 'admin_users', 'business_hours', 'schedule_blocks']) {
    await expectError(asAnon((c) => c.query(`select * from public.${t} limit 1`)), /permission denied/);
  }
  await expectError(asAnon((c) => c.query(`select public.create_booking($1,now(),'x','x',null,true)`, [S.serviceA])), /permission denied/);
  await expectError(asAnon((c) => c.query(`select public.get_booking(gen_random_uuid())`)), /permission denied/);
  await expectError(asAnon((c) => c.query(`select public.admin_dashboard(current_date, current_date)`)), /permission denied/);
  await expectError(asAnon((c) => c.query(`select private.is_admin()`)), /permission denied/);
});

test('acesso não autorizado: usuária logada que não é admin não vê nem altera nada', async () => {
  await book(S.serviceA, spInstant(D, '09:00'));
  const rows = await asUser(STRANGER, async (c) => ({
    clients: (await c.query('select * from public.clients')).rowCount,
    appts: (await c.query('select * from public.appointments')).rowCount,
    payments: (await c.query('select * from public.payments')).rowCount,
    audit: (await c.query('select * from public.audit_log')).rowCount,
  }));
  assert.deepEqual(rows, { clients: 0, appts: 0, payments: 0, audit: 0 });
  const [{ id }] = await sql('select id from public.appointments');
  await expectError(asUser(STRANGER, (c) => c.query(`select public.admin_set_status($1,'cancelled')`, [id])), /FORBIDDEN/);
  await expectError(asUser(STRANGER, (c) => c.query(`select public.admin_dashboard(current_date, current_date)`)), /FORBIDDEN/);
  await expectError(asUser(STRANGER, (c) => c.query(`insert into public.admin_users (user_id) values ($1)`, [STRANGER.id])), /permission denied/);
  await expectError(asUser(STRANGER, (c) => c.query(`select public.create_booking($1,now(),'x','x',null,true)`, [S.serviceA])), /permission denied/);
  const upd = await asUser(STRANGER, (c) => c.query(`update public.services set price = 1`));
  assert.equal(upd.rowCount, 0);
  assert.equal(await asUser(STRANGER, async (c) => (await c.query('select public.am_i_admin() r')).rows[0].r), null);
});

test('nem a proprietária altera pagamentos/agendamentos por fora das funções', async () => {
  await book(S.serviceA, spInstant(D, '09:00'));
  await expectError(asUser(OWNER, (c) => c.query(`update public.appointments set amount_paid = 100`)), /permission denied/);
  await expectError(asUser(OWNER, (c) => c.query(`insert into public.payments (appointment_id, amount, paid_on, method) select id, 1, current_date, 'pix' from public.appointments`)), /permission denied/);
  await expectError(asUser(OWNER, (c) => c.query(`delete from public.audit_log`)), /permission denied/);
  await expectError(pool.query(`update public.appointments set amount_paid = 100`), /AMOUNT_PAID_IS_DERIVED/);
});

test('LGPD: anonimizar cliente preserva o financeiro', async () => {
  await sql('update public.settings set min_advance_hours = 0');
  const r = await book(S.serviceA, spInstant(D, '09:00'), { name: 'Bia Ramos', phone: '11944443333' });
  const [{ id, client_id }] = await sql('select id, client_id from public.appointments where code=$1', [r.code]);
  await expectError(asUser(OWNER, (c) => c.query('select public.admin_anonymize_client($1)', [client_id])), /FUTURE_APPOINTMENTS/);
  await asUser(OWNER, (c) => c.query(`select public.admin_set_status($1,'cancelled')`, [id]));
  await asUser(OWNER, (c) => c.query('select public.admin_anonymize_client($1)', [client_id]));
  const [cl] = await sql('select name, phone from public.clients where id=$1', [client_id]);
  assert.deepEqual(cl, { name: 'Cliente anonimizada', phone: null });
});

test('limite de tentativas (rate limit)', async () => {
  const hit = () => asService(async (c) => (await c.query(`select public.check_rate_limit('login:abc', 3, 60) ok`)).rows[0].ok);
  assert.deepEqual([await hit(), await hit(), await hit(), await hit()], [true, true, true, false]);
});

test('limite de 3 agendamentos ativos por telefone', async () => {
  for (const t of ['09:00', '11:00', '13:00']) await book(S.serviceA, spInstant(D, t));
  await expectError(book(S.serviceA, spInstant(D, '15:00')), /TOO_MANY_ACTIVE/);
});

test('horários de funcionamento não podem se sobrepor', async () => {
  await expectError(pool.query(`insert into public.business_hours (weekday, start_time, end_time) values (1,'17:00','20:00')`), /HOURS_OVERLAP/);
});
