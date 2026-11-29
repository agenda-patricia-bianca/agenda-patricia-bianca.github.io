// =============================================================================
// SOMENTE PARA TESTES LOCAIS. Um "mini Supabase" (subconjunto do PostgREST e do
// Auth) sobre o Postgres real, para rodar o app de ponta a ponta sem a nuvem.
// Cada requisição roda com o papel do JWT (anon / authenticated / service_role)
// e com request.jwt.claims — ou seja, o RLS e as funções do banco valem de fato.
// =============================================================================
import http from 'node:http';
import crypto from 'node:crypto';
import pg from 'pg';

pg.types.setTypeParser(1700, (v) => Number(v)); // numeric → number (como o PostgREST)
pg.types.setTypeParser(1082, (v) => v); // date → 'yyyy-mm-dd' (como o PostgREST)

export const JWT_SECRET = 'e2e-test-secret-only-for-local-gateway-123456';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
export function signJwt(payload, ttl = 3600) {
  const now = Math.floor(Date.now() / 1000);
  const body = { iat: now, exp: now + ttl, ...payload };
  const data = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(body)}`;
  return `${data}.${crypto.createHmac('sha256', JWT_SECRET).update(data).digest('base64url')}`;
}
function verifyJwt(token) {
  const [h, p, s] = String(token).split('.');
  if (!s) return null;
  const expect = crypto.createHmac('sha256', JWT_SECRET).update(`${h}.${p}`).digest('base64url');
  if (!crypto.timingSafeEqual(Buffer.from(expect), Buffer.from(s.padEnd(expect.length).slice(0, expect.length)))) return null;
  const claims = JSON.parse(Buffer.from(p, 'base64url').toString());
  if (claims.exp < Date.now() / 1000) return null;
  return claims;
}
export const ANON_KEY = signJwt({ role: 'anon' }, 3600 * 24 * 365);
export const SERVICE_KEY = signJwt({ role: 'service_role' }, 3600 * 24 * 365);

const IDENT = /^[a-z_][a-z0-9_]*$/;
const id = (s) => {
  if (!IDENT.test(s)) throw Object.assign(new Error(`identificador inválido: ${s}`), { status: 400 });
  return `"${s}"`;
};
const EMBEDS = { clients: { table: 'clients', fk: 'client_id' } };

function colExpr(raw) {
  const m = raw.match(/^([a-z_][a-z0-9_]*)(?:->>([a-z_][a-z0-9_]*))?$/);
  if (!m) throw Object.assign(new Error(`coluna inválida: ${raw}`), { status: 400 });
  return m[2] ? `${id(m[1])}->>'${m[2]}'` : id(m[1]);
}

function selectList(select = '*') {
  const parts = [];
  let depth = 0, cur = '';
  for (const ch of select) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  if (cur) parts.push(cur);
  return parts.map((p) => {
    p = p.trim();
    if (p === '*') return 't.*';
    const emb = p.match(/^([a-z_]+)\((.*)\)$/);
    if (emb) {
      const e = EMBEDS[emb[1]];
      if (!e) throw Object.assign(new Error(`embed não suportado: ${emb[1]}`), { status: 400 });
      const cols = emb[2].split(',').map((c) => id(c.trim())).join(',');
      return `(select to_jsonb(x) from (select ${cols} from public.${id(e.table)} e where e.id = t.${id(e.fk)}) x) as ${id(emb[1])}`;
    }
    return `t.${id(p)}`;
  }).join(', ');
}

function condition(col, opval, params) {
  const dot = opval.indexOf('.');
  const op = opval.slice(0, dot);
  let val = opval.slice(dot + 1);
  const c = colExpr(col);
  const push = (v) => { params.push(v); return `$${params.length}`; };
  switch (op) {
    case 'eq': return `${c} = ${push(val)}`;
    case 'neq': return `${c} <> ${push(val)}`;
    case 'gt': return `${c} > ${push(val)}`;
    case 'gte': return `${c} >= ${push(val)}`;
    case 'lt': return `${c} < ${push(val)}`;
    case 'lte': return `${c} <= ${push(val)}`;
    case 'like': return `${c}::text like ${push(val.replace(/\*/g, '%'))}`;
    case 'ilike': return `${c}::text ilike ${push(val.replace(/\*/g, '%'))}`;
    case 'is': {
      if (!['null', 'true', 'false'].includes(val)) throw Object.assign(new Error('is inválido'), { status: 400 });
      return `${c} is ${val}`;
    }
    case 'in': {
      val = val.replace(/^\(|\)$/g, '');
      const items = val.split(',').map((v) => v.replace(/^"|"$/g, ''));
      return `${c}::text = any(${push(items)}::text[])`;
    }
    default: throw Object.assign(new Error(`operador não suportado: ${op}`), { status: 400 });
  }
}

function splitTop(s) {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
function logical(kind, inner, params) {
  const parts = splitTop(inner).map((p) => {
    const m = p.match(/^(and|or)\((.*)\)$/);
    if (m) return `(${logical(m[1], m[2], params)})`;
    const [col, ...rest] = p.split('.');
    return condition(col, rest.join('.'), params);
  });
  return parts.join(kind === 'and' ? ' and ' : ' or ');
}

const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);
function buildWhere(url, params) {
  const conds = [];
  for (const [k, v] of url.searchParams) {
    if (RESERVED.has(k)) continue;
    if (k === 'or' || k === 'and') conds.push(`(${logical(k, v.replace(/^\(|\)$/g, ''), params)})`);
    else conds.push(condition(k, v, params));
  }
  return conds.length ? `where ${conds.join(' and ')}` : '';
}
function buildOrder(url) {
  const o = url.searchParams.get('order');
  if (!o) return '';
  return 'order by ' + o.split(',').map((p) => {
    const [c, dir = 'asc', nulls] = p.split('.');
    return `t.${id(c)} ${dir === 'desc' ? 'desc' : 'asc'}${nulls === 'nullslast' ? ' nulls last' : nulls === 'nullsfirst' ? ' nulls first' : ''}`;
  }).join(', ');
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(body === undefined ? '' : JSON.stringify(body));
}
function pgError(res, e) {
  const status = e.status ?? (e.code === '42501' ? 403 : e.code === 'PGRST116' ? 406 : 400);
  send(res, status, { code: e.code ?? 'ERR', message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
}

export function createGateway({ connectionString, port = 54321, log = false }) {
  const pool = new pg.Pool({ connectionString, max: 20 });
  const refreshTokens = new Map();
  const procCache = new Map();

  async function withRole(claims, fn) {
    const c = await pool.connect();
    try {
      await c.query('begin');
      const role = ['anon', 'authenticated', 'service_role'].includes(claims?.role) ? claims.role : 'anon';
      await c.query(`set local role ${role}`);
      await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims ?? {})]);
      const r = await fn(c);
      await c.query('commit');
      return r;
    } catch (e) {
      await c.query('rollback').catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  }

  function userJson(u) {
    return { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: { provider: 'email' }, user_metadata: {}, created_at: new Date().toISOString() };
  }
  function session(u) {
    const access = signJwt({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated' });
    const refresh = crypto.randomBytes(24).toString('hex');
    refreshTokens.set(refresh, u);
    return { access_token: access, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: refresh, user: userJson(u) };
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    const token = (req.headers.authorization ?? '').replace(/^Bearer /i, '') || req.headers.apikey;
    const claims = verifyJwt(token);
    if (log) console.log(req.method, url.pathname + url.search, claims?.role);
    try {
      // ------------------------------------------------------------------ AUTH
      if (url.pathname === '/auth/v1/token') {
        const body = JSON.parse((await readBody(req)).toString() || '{}');
        const grant = url.searchParams.get('grant_type');
        if (grant === 'password') {
          const hash = crypto.createHash('sha256').update(String(body.password)).digest('hex');
          const { rows } = await pool.query('select id, email from auth.users where lower(email) = lower($1) and password_sha = $2', [body.email, hash]);
          if (!rows[0]) return send(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials', code: 'invalid_credentials', msg: 'Invalid login credentials' });
          return send(res, 200, session(rows[0]));
        }
        if (grant === 'refresh_token') {
          const u = refreshTokens.get(body.refresh_token);
          if (!u) return send(res, 400, { error: 'invalid_grant', code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
          refreshTokens.delete(body.refresh_token);
          return send(res, 200, session(u));
        }
        return send(res, 400, { msg: 'unsupported grant' });
      }
      if (url.pathname === '/auth/v1/user') {
        if (!claims?.sub) return send(res, 401, { code: 'bad_jwt', msg: 'invalid JWT' });
        return send(res, 200, userJson({ id: claims.sub, email: claims.email }));
      }
      if (url.pathname === '/auth/v1/logout') {
        await readBody(req);
        res.writeHead(204).end();
        return;
      }

      // ------------------------------------------------------------------ RPC
      const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/);
      if (rpc) {
        const fn = rpc[1];
        const args = JSON.parse((await readBody(req)).toString() || '{}');
        if (!procCache.has(fn)) {
          const { rows } = await pool.query(`select proretset from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [fn]);
          if (!rows[0]) return send(res, 404, { code: 'PGRST202', message: `Could not find the function public.${fn}` });
          procCache.set(fn, rows[0].proretset);
        }
        const keys = Object.keys(args);
        const params = keys.map((k) => args[k]);
        const call = `public.${id(fn)}(${keys.map((k, i) => `${id(k)} := $${i + 1}`).join(', ')})`;
        const out = await withRole(claims, async (c) => {
          if (procCache.get(fn)) return (await c.query(`select * from ${call}`, params)).rows;
          return (await c.query(`select ${call} as v`, params)).rows[0].v;
        });
        return send(res, 200, out);
      }

      // ------------------------------------------------------------------ TABELAS
      const tbl = url.pathname.match(/^\/rest\/v1\/([a-z_]+)$/);
      if (tbl) {
        const table = `public.${id(tbl[1])}`;
        const prefer = String(req.headers.prefer ?? '');
        const wantsObject = String(req.headers.accept ?? '').includes('vnd.pgrst.object');
        const params = [];
        const where = buildWhere(url, params);
        const result = await withRole(claims, async (c) => {
          if (req.method === 'GET' || req.method === 'HEAD') {
            const limit = url.searchParams.get('limit');
            const offset = url.searchParams.get('offset');
            const sql = `select ${selectList(url.searchParams.get('select') ?? '*')} from ${table} t ${where} ${buildOrder(url)}
              ${limit ? `limit ${Number(limit)}` : ''} ${offset ? `offset ${Number(offset)}` : ''}`;
            const rows = (await c.query(sql, params)).rows;
            let count = null;
            if (prefer.includes('count=exact')) count = (await c.query(`select count(*)::int n from ${table} t ${where}`, params)).rows[0].n;
            return { rows, count };
          }
          const body = JSON.parse((await readBody(req)).toString() || 'null');
          const returning = prefer.includes('return=representation') ? `returning ${selectList(url.searchParams.get('select') ?? '*').replace(/\bt\./g, '')}` : '';
          if (req.method === 'POST') {
            const list = Array.isArray(body) ? body : [body];
            const cols = Object.keys(list[0]);
            const values = list.map((row) => `(${cols.map((k) => { params.push(row[k] ?? null); return `$${params.length}`; }).join(',')})`);
            const sql = `insert into ${table} (${cols.map(id).join(',')}) values ${values.join(',')} ${returning}`;
            return { rows: (await c.query(sql, params)).rows };
          }
          if (req.method === 'PATCH') {
            const sets = Object.keys(body).map((k) => { params.push(body[k]); return `${id(k)} = $${params.length}`; });
            const sql = `update ${table} t set ${sets.join(', ')} ${where} ${returning}`;
            return { rows: (await c.query(sql, params)).rows };
          }
          if (req.method === 'DELETE') {
            return { rows: (await c.query(`delete from ${table} t ${where} ${returning}`, params)).rows };
          }
          throw Object.assign(new Error('método não suportado'), { status: 405 });
        });
        const headers = result.count !== null && result.count !== undefined ? { 'content-range': `0-${Math.max(result.rows.length - 1, 0)}/${result.count}` } : {};
        if (req.method === 'HEAD') { res.writeHead(200, headers).end(); return; }
        if (wantsObject) {
          if (result.rows.length !== 1) return pgError(res, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', status: 406 });
          return send(res, 200, result.rows[0], headers);
        }
        if (req.method !== 'GET' && !prefer.includes('return=representation')) { res.writeHead(204, headers).end(); return; }
        return send(res, req.method === 'POST' ? 201 : 200, result.rows, headers);
      }

      return send(res, 404, { message: 'not found' });
    } catch (e) {
      if (log) console.error('  ↳', e.message);
      return pgError(res, e);
    }
  });

  return new Promise((resolve) => server.listen(port, () => resolve({ server, pool, close: async () => { server.close(); await pool.end(); } })));
}
