// Testes de ponta a ponta: navegador real (Chrome) → Next.js (build de produção)
// → gateway local → Postgres com as migrações reais.
//   npm run build && node --test tests/e2e/flows.e2e.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import pg from 'pg';
import { createGateway, ANON_KEY, SERVICE_KEY, signJwt } from './gateway.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DB = 'raph_e2e';
const PGHOST = process.env.PGHOST ?? '/tmp';
const CONN = `postgres://postgres@localhost/${DB}?host=${PGHOST}`;
const APP = 'http://localhost:3100';
const GW_PORT = 54329;
const SHOTS = path.join(ROOT, 'test-results', 'screens');
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';

const OWNER = { id: crypto.randomUUID(), email: 'patricia@teste.local', password: 'SenhaForte#2026' };
const STRANGER = { id: crypto.randomUUID(), email: 'curiosa@teste.local', password: 'OutraSenha#2026' };

let gw, app, browser, sql;
const psql = (args) => execSync(`psql -h ${PGHOST} -U postgres -v ON_ERROR_STOP=1 -q ${args}`, { stdio: 'pipe' });

before(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  psql(`-c "drop database if exists ${DB}" -c "create database ${DB}"`);
  psql(`-d ${DB} -f supabase/tests/00_supabase_shim.sql`);
  for (const f of fs.readdirSync(path.join(ROOT, 'supabase/migrations')).sort()) psql(`-d ${DB} -f supabase/migrations/${f}`);

  sql = new pg.Pool({ connectionString: CONN });
  const sha = (p) => crypto.createHash('sha256').update(p).digest('hex');
  await sql.query('alter table auth.users add column password_sha text');
  await sql.query('insert into auth.users (id, email, password_sha) values ($1,$2,$3),($4,$5,$6)',
    [OWNER.id, OWNER.email, sha(OWNER.password), STRANGER.id, STRANGER.email, sha(STRANGER.password)]);
  await sql.query(`insert into public.admin_users (user_id, role) values ($1, 'owner')`, [OWNER.id]);
  // Dados de TESTE (não vão para produção)
  await sql.query(`update public.settings set tagline = 'Unhas delicadas, feitas com carinho', whatsapp_number = '5511999990000',
    instagram_url = 'https://instagram.com/perfil_teste', address_line = 'Endereço de teste, 123', service_info = 'Atendimento com hora marcada.',
    salon_rules = '1. Regra de teste.', about_text = 'Texto de apresentação de teste.', deposit_amount = 50`);
  await sql.query(`insert into public.business_hours (weekday, start_time, end_time) select d, '09:00', '18:00' from generate_series(0,6) d`);
  await sql.query(`insert into public.services (name, description, price, duration_minutes, display_order) values
    ('Serviço Teste A', 'Descrição do serviço A', 100, 60, 1), ('Serviço Teste B', 'Descrição do serviço B', 180, 120, 2)`);

  gw = await createGateway({ connectionString: CONN, port: GW_PORT });
  app = spawn('npx', ['next', 'start', '-p', '3100'], {
    cwd: ROOT,
    env: {
      ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1',
      SUPABASE_URL: `http://localhost:${GW_PORT}`, SUPABASE_ANON_KEY: ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
      SITE_URL: APP, RATE_LIMIT_SALT: 'salt-de-teste-e2e-1234567890',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  app.stderr.on('data', (d) => process.stderr.write(`[next] ${d}`));
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(APP)).ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
});

after(async () => {
  await browser?.close();
  try { process.kill(-app.pid, 'SIGTERM'); } catch {}
  await gw?.close();
  await sql?.end();
});

const mobile = () => browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', reducedMotion: 'reduce' });
const desktop = () => browser.newContext({ viewport: { width: 1360, height: 900 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', reducedMotion: 'reduce' });
const alertOf = (page) => page.locator('[role=alert]:not(#__next-route-announcer__)');
const shot = (page, name, fullPage = true) => page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage });

/** Percorre o fluxo até a etapa "Seus dados". dayIndex escolhe o dia; retorna o horário escolhido. */
async function goToDetails(page, { service = 'Serviço Teste A', dayIndex = 1, slotIndex = 0, screenshots = false } = {}) {
  await page.goto(`${APP}/agendar`);
  await page.getByRole('button', { name: new RegExp(service) }).click();
  await page.getByRole('option').nth(dayIndex).click();
  const slots = page.locator('button[aria-pressed]');
  await slots.first().waitFor();
  if (screenshots) await shot(page, '03-agendar-data-hora');
  const label = (await slots.nth(slotIndex).textContent()).trim();
  await slots.nth(slotIndex).click();
  await page.locator('#name').waitFor();
  return label;
}
async function fillDetails(page, name, phone) {
  await page.locator('#name').fill(name);
  await page.locator('#phone').fill(phone);
  await page.getByRole('checkbox').check();
}

// ---------------------------------------------------------------------------
test('site público renderiza com dados configurados e sem erros de CSP', async () => {
  const ctx = await mobile();
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(APP);
  await assert.doesNotReject(page.getByRole('heading', { name: /Patr[ií]cia/i }).first().waitFor());
  assert.ok(await page.getByText('Serviço Teste A').isVisible());
  assert.ok(await page.getByRole('link', { name: /Agendar horário/i }).first().isVisible());
  assert.ok(await page.locator('a[href^="https://api.whatsapp.com/send?phone=5511999990000"]').first().count());
  assert.ok(await page.locator('a[href="https://instagram.com/perfil_teste"]').first().count());
  await shot(page, '01-home-celular');
  const csp = (await page.request.get(APP)).headers()['content-security-policy'];
  assert.match(csp, /script-src 'self' 'nonce-/);
  assert.deepEqual(errors.filter((e) => !e.includes('favicon')), []);
  const d = await desktop();
  const p2 = await d.newPage();
  await p2.goto(APP);
  await shot(p2, '02-home-desktop');
  await d.close();
  await ctx.close();
});

let firstToken;
test('cliente realiza agendamento e vê a tela de confirmação (persistente)', async () => {
  const ctx = await mobile();
  const page = await ctx.newPage();
  const time = await goToDetails(page, { dayIndex: 1, screenshots: true });
  await fillDetails(page, 'Mariana Teste', '11987650001');
  await shot(page, '04-agendar-dados');
  await page.getByRole('button', { name: /Solicitar agendamento/ }).click();
  await page.waitForURL(/\/agendamento\/[0-9a-f-]{36}\?novo=1/);
  await page.getByText('Solicitação enviada!').waitFor();
  const body = (await page.textContent('main')).replace(/\u00a0/g, ' ');
  assert.match(body, /PB-[A-Z0-9]{6}/);
  assert.ok(body.includes('Mariana'));
  assert.ok(body.includes('Serviço Teste A'));
  assert.ok(body.includes(time));
  assert.ok(body.includes('R$ 100,00'));
  assert.ok(body.includes('R$ 50,00')); // sinal informativo
  await shot(page, '05-confirmacao');
  firstToken = page.url().match(/agendamento\/([0-9a-f-]{36})/)[1];
  // recarregar sem ?novo continua mostrando o agendamento
  await page.goto(`${APP}/agendamento/${firstToken}`);
  await page.getByText('Aguardando confirmação').first().waitFor();
  const headers = (await page.request.get(`${APP}/agendamento/${firstToken}`)).headers();
  assert.equal(headers['referrer-policy'], 'no-referrer');
  assert.match(headers['x-robots-tag'], /noindex/);
  await ctx.close();
});

test('duas clientes tentando o mesmo horário ao mesmo tempo: só uma consegue', async () => {
  const [c1, c2] = await Promise.all([mobile(), mobile()]);
  const [p1, p2] = await Promise.all([c1.newPage(), c2.newPage()]);
  const t1 = await goToDetails(p1, { dayIndex: 2 });
  const t2 = await goToDetails(p2, { dayIndex: 2 });
  assert.equal(t1, t2);
  await fillDetails(p1, 'Cliente Um', '11987650002');
  await fillDetails(p2, 'Cliente Dois', '11987650003');
  await Promise.all([
    p1.getByRole('button', { name: /Solicitar agendamento/ }).click(),
    p2.getByRole('button', { name: /Solicitar agendamento/ }).click(),
  ]);
  const outcome = async (p) => Promise.race([
    p.waitForURL(/\/agendamento\//, { timeout: 15000 }).then(() => 'ok'),
    alertOf(p).waitFor({ timeout: 15000 }).then(async () => (await alertOf(p).textContent())),
  ]);
  const results = await Promise.all([outcome(p1), outcome(p2)]);
  assert.equal(results.filter((r) => r === 'ok').length, 1, JSON.stringify(results));
  const loser = results.find((r) => r !== 'ok');
  assert.match(loser, /não está mais disponível/);
  const loserPage = results[0] === 'ok' ? p2 : p1;
  // a perdedora volta para a escolha de horário, e o horário disputado sumiu
  await loserPage.locator('button[aria-pressed]').first().waitFor();
  const times = await loserPage.locator('button[aria-pressed]').allTextContents();
  assert.ok(!times.map((t) => t.trim()).includes(t1));
  await shot(loserPage, '06-horario-disputado');
  const { rows } = await sql.query(`select count(*)::int n from appointments where status <> 'cancelled' and booked_name in ('Cliente Um','Cliente Dois')`);
  assert.equal(rows[0].n, 1);
  await Promise.all([c1.close(), c2.close()]);
});

let adminCtx, adminPage;
test('proprietária entra no painel e confirma o agendamento', async () => {
  adminCtx = await mobile();
  adminPage = await adminCtx.newPage();
  await adminPage.goto(`${APP}/admin`);
  await adminPage.waitForURL(/\/admin\/login/);
  await adminPage.locator('#email').fill(OWNER.email);
  await adminPage.locator('#password').fill(OWNER.password);
  await adminPage.getByRole('button', { name: 'Entrar' }).click();
  await adminPage.waitForURL(`${APP}/admin`);
  await adminPage.getByText('Aguardando sua confirmação').waitFor();
  const cookies = await adminCtx.cookies();
  const auth = cookies.find((c) => c.name.includes('auth-token'));
  assert.ok(auth, 'cookie de sessão');
  assert.equal(auth.httpOnly, true);
  await shot(adminPage, '07-painel-inicio');

  await adminPage.getByRole('link', { name: /Mariana Teste/ }).first().click();
  await adminPage.waitForURL(/\/admin\/agendamentos\//);
  await adminPage.getByRole('button', { name: 'Confirmar' }).click();
  await adminPage.getByText('Confirmado', { exact: true }).first().waitFor();
  const { rows } = await sql.query(`select status, payment_status from appointments where booked_name = 'Mariana Teste'`);
  assert.deepEqual(rows[0], { status: 'confirmed', payment_status: 'pending' }); // confirmado ≠ pago
});

test('proprietária registra pagamento parcial e depois integral; excedente é barrado', async () => {
  const p = adminPage;
  await p.locator('#amount').fill('40,00');
  await p.getByRole('button', { name: 'Registrar pagamento' }).click();
  await p.getByText('Pagamento parcial').first().waitFor();
  let r = (await sql.query(`select amount_paid, payment_status from appointments where booked_name='Mariana Teste'`)).rows[0];
  assert.deepEqual(r, { amount_paid: 40, payment_status: 'partial' });
  await p.reload();
  assert.equal(await p.locator('#amount').inputValue(), '60,00'); // sugere o restante
  await shot(p, '08-pagamento-parcial');

  await p.getByRole('button', { name: 'Registrar pagamento' }).click();
  await p.getByText('Quitado').first().waitFor();
  r = (await sql.query(`select amount_paid, payment_status from appointments where booked_name='Mariana Teste'`)).rows[0];
  assert.deepEqual(r, { amount_paid: 100, payment_status: 'paid' });

  await p.reload();
  await p.locator('#amount').fill('10,00');
  await p.getByText(/Só é possível registrar com autorização/).waitFor();
  await p.getByRole('button', { name: 'Registrar pagamento' }).click();
  await alertOf(p).filter({ hasText: /ultrapassa/ }).waitFor();
  r = (await sql.query(`select amount_paid from appointments where booked_name='Mariana Teste'`)).rows[0];
  assert.equal(r.amount_paid, 100);
  const hist = await sql.query(`select action from audit_log where action like 'payment%' order by id`);
  assert.deepEqual(hist.rows.map((x) => x.action), ['payment_registered', 'payment_registered']);
  await shot(p, '09-pagamento-quitado-e-excedente');

  await p.goto(`${APP}/admin/agenda?v=mes`);
  await shot(p, '10-agenda-mes');
  await p.goto(`${APP}/admin/clientes`);
  await p.getByText('Mariana Teste').waitFor();
});

test('cliente remarca e depois cancela pelo link do agendamento', async () => {
  const ctx = await mobile();
  const page = await ctx.newPage();
  // agendamento novo bem no futuro (prazos de 24h ok)
  const time = await goToDetails(page, { service: 'Serviço Teste B', dayIndex: 5 });
  await fillDetails(page, 'Paula Remarca', '11987650004');
  await page.getByRole('button', { name: /Solicitar agendamento/ }).click();
  await page.waitForURL(/\/agendamento\//);
  const token = page.url().match(/agendamento\/([0-9a-f-]{36})/)[1];
  const before = (await sql.query(`select starts_at from appointments where public_token=$1`, [token])).rows[0].starts_at;

  await page.getByRole('button', { name: 'Remarcar', exact: true }).click();
  await page.getByRole('option').nth(6).click();
  await page.locator('button[aria-pressed]').first().click();
  await page.getByRole('button', { name: /Remarcar para/ }).click();
  await page.getByRole('button', { name: 'Remarcar', exact: true }).waitFor();
  await page.getByRole('button', { name: /Remarcar para/ }).waitFor({ state: 'detached' });
  const afterRow = (await sql.query(`select starts_at, reschedule_count from appointments where public_token=$1`, [token])).rows[0];
  assert.notEqual(afterRow.starts_at.toISOString(), before.toISOString());
  assert.equal(afterRow.reschedule_count, 1);
  assert.ok(time);

  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.getByRole('button', { name: 'Confirmar cancelamento' }).click();
  await page.getByText('Agendamento cancelado').waitFor();
  const st = (await sql.query(`select status, cancelled_by from appointments where public_token=$1`, [token])).rows[0];
  assert.deepEqual(st, { status: 'cancelled', cancelled_by: 'client' });
  await shot(page, '11-cancelado-pela-cliente');
  await ctx.close();
});

test('proprietária cancela e remarca pelo painel', async () => {
  const { rows } = await sql.query(`select id from appointments where booked_name in ('Cliente Um','Cliente Dois') and status='pending'`);
  const id = rows[0].id;
  const p = adminPage;
  await p.goto(`${APP}/admin/agendamentos/${id}`);
  // remarcar: escolhe dia +8 e primeiro horário livre
  const target = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(Date.now() + 8 * 864e5));
  await p.locator('#slot-date').fill(target);
  await p.locator('section').filter({ hasText: 'Remarcar' }).locator('button.tabular-nums').first().click();
  await p.getByRole('button', { name: 'Salvar novo horário' }).click();
  await p.getByText('Horário remarcado.').waitFor();
  const r1 = (await sql.query(`select reschedule_count from appointments where id=$1`, [id])).rows[0];
  assert.equal(r1.reschedule_count, 1);

  await p.locator('#reason').fill('Cliente pediu');
  const cancel = p.getByRole('button', { name: 'Cancelar', exact: true });
  await cancel.click(); // arma
  await p.getByRole('button', { name: 'Toque de novo para confirmar' }).click();
  await p.getByText('Cancelado no painel').waitFor();
  const r2 = (await sql.query(`select status, cancelled_by, cancel_reason from appointments where id=$1`, [id])).rows[0];
  assert.deepEqual(r2, { status: 'cancelled', cancelled_by: 'admin', cancel_reason: 'Cliente pediu' });
  await shot(p, '12-detalhe-cancelado');
});

test('cadastro manual de agendamento pelo painel', async () => {
  const p = adminPage;
  await p.goto(`${APP}/admin/agendamentos/novo`);
  await p.getByRole('button', { name: 'Nova cliente' }).click();
  await p.locator('#nc-name').fill('Joana Manual');
  await p.locator('#nc-phone').fill('11987650009');
  await p.locator('#serviceId').selectOption({ index: 1 });
  const target = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(Date.now() + 9 * 864e5));
  await p.locator('#slot-date').fill(target);
  await p.locator('button.tabular-nums').first().click();
  await p.getByRole('button', { name: 'Criar agendamento' }).click();
  await p.waitForURL(/\/admin\/agendamentos\/[0-9a-f-]{36}\?criado=1/);
  const r = (await sql.query(`select status, source from appointments where booked_name='Joana Manual'`)).rows[0];
  assert.deepEqual(r, { status: 'confirmed', source: 'admin' });
  await adminCtx.close();
});

test('acesso não autorizado ao painel e ao banco é bloqueado', async () => {
  const ctx = await mobile();
  const page = await ctx.newPage();
  for (const path of ['/admin', '/admin/clientes', '/admin/configuracoes']) {
    await page.goto(`${APP}${path}`);
    assert.match(page.url(), /\/admin\/login$/);
  }
  // usuária com login válido, mas que não é administradora
  await page.locator('#email').fill(STRANGER.email);
  await page.locator('#password').fill(STRANGER.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByText('E-mail ou senha incorretos.').waitFor();
  assert.match(page.url(), /\/admin\/login$/);
  await page.goto(`${APP}/admin`);
  assert.match(page.url(), /\/admin\/login$/);
  await shot(page, '13-login-negado');

  // força bruta: depois de 5 erros para o mesmo e-mail, bloqueia
  for (let i = 0; i < 6; i++) {
    await page.locator('#email').fill('alvo@teste.local');
    await page.locator('#password').fill(`errada-${i}-xyz`);
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/admin/login')),
      page.getByRole('button', { name: 'Entrar' }).click(),
    ]);
    await page.getByRole('button', { name: 'Entrar' }).and(page.locator(':enabled')).waitFor();
  }
  assert.match(await alertOf(page).textContent(), /Muitas tentativas/);
  await ctx.close();

  // API do banco com a chave pública: nada
  const gwUrl = `http://localhost:${GW_PORT}`;
  const anon = await fetch(`${gwUrl}/rest/v1/appointments?select=*`, { headers: { apikey: ANON_KEY } });
  assert.equal(anon.status, 403);
  const rpc = await fetch(`${gwUrl}/rest/v1/rpc/create_booking`, { method: 'POST', headers: { apikey: ANON_KEY, 'content-type': 'application/json' }, body: '{}' });
  assert.ok(rpc.status >= 400);
  // usuária logada (não admin) via API: listas vazias e funções negadas
  const jwt = signJwt({ sub: STRANGER.id, email: STRANGER.email, role: 'authenticated' });
  const h = { apikey: ANON_KEY, authorization: `Bearer ${jwt}`, 'content-type': 'application/json' };
  assert.deepEqual(await (await fetch(`${gwUrl}/rest/v1/clients?select=*`, { headers: h })).json(), []);
  assert.deepEqual(await (await fetch(`${gwUrl}/rest/v1/payments?select=*`, { headers: h })).json(), []);
  const pay = await fetch(`${gwUrl}/rest/v1/rpc/admin_register_payment`, { method: 'POST', headers: h,
    body: JSON.stringify({ p_appointment_id: crypto.randomUUID(), p_amount: 10, p_paid_on: '2026-01-01', p_method: 'pix', p_notes: null }) });
  assert.equal(pay.status, 403);
  // página do agendamento com token inexistente
  const nf = await fetch(`${APP}/agendamento/${crypto.randomUUID()}`);
  assert.equal(nf.status, 404);
});
