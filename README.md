# Patrícia Bianca · Agenda online

Site, agendamento online e painel administrativo (agenda, clientes, serviços e controle financeiro manual).

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, Storage) · deploy na Vercel.

---

## 1. Arquitetura em uma página

```
Navegador ──► Next.js (Vercel) ──► Supabase
                │                    ├─ Postgres  (RLS em todas as tabelas)
                │                    ├─ Auth      (login da proprietária)
                │                    └─ Storage   (fotos — bucket "media")
                ├─ Site público / agendamento: Server Actions → funções do banco (chave secreta, só no servidor)
                └─ Painel: sessão da usuária (cookie httpOnly) → RLS + funções que conferem o papel
```

- **Nenhuma chave vai para o navegador.** Nem a pública: todo acesso ao Supabase sai do servidor.
- **O papel `anon` não lê nem executa nada.** O fluxo público só acontece por funções específicas
  (`get_available_days`, `get_available_slots`, `create_booking`, `get_booking`, `cancel_booking`,
  `reschedule_booking`) que validam tudo no banco e nunca devolvem dados de outras clientes.
- **Horário duplicado é impossível:** `EXCLUDE USING gist (occupied WITH &&)` em `appointments`.
  `occupied` = início → fim + intervalo entre atendimentos. Vale para pedidos simultâneos.
- **Pagamentos:** só por `admin_register_payment` (proprietária). O valor pago é recalculado por gatilho,
  com bloqueio da linha (dois registros simultâneos não estouram o total). Valor acima do total só com
  autorização + motivo, gravados na auditoria. Pagamentos não podem ser editados nem apagados — só estornados com motivo.
- **Situação do atendimento** (`pending`, `confirmed`, `completed`, `cancelled`, `no_show`) e
  **situação financeira** (`pending`, `partial`, `paid`, calculada) são campos independentes.
- **Auditoria:** gatilhos gravam antes/depois de cada alteração em `audit_log` (imutável) + registros
  específicos para pagamentos, estornos, mudanças de situação e remarcações.

### Tabelas

| Tabela | Conteúdo |
|---|---|
| `admin_users` | quem acessa o painel e o papel (`owner` = tudo; `staff` = agenda, sem financeiro/configurações) |
| `settings` | nome, textos, contatos, endereço, regras da agenda (antecedência, intervalo, cancelamento…) |
| `business_hours` | expediente por dia da semana (vários intervalos por dia) |
| `schedule_blocks` | bloqueios: férias, folgas, horários pontuais |
| `services` | nome, descrição, preço, duração, imagem, ativo/arquivado |
| `clients` | nome, telefone (único → sem duplicidade), observações internas |
| `appointments` | agendamento, código `PB-XXXXXX`, token secreto do link, valores, situações |
| `payments` | recebimentos (valor, data, forma, observação, estorno) |
| `gallery_images` | fotos da galeria |
| `audit_log` | histórico de alterações (somente leitura) |
| `private.rate_limits` | limite de tentativas (login, agendamento) — fora da API |

### Segurança implementada

| Requisito | Como |
|---|---|
| Senha com hash | Supabase Auth (bcrypt). O app nunca vê a senha armazenada. |
| Papéis e permissões | `admin_users.role` + RLS + checagem dentro de cada função + checagem nas Server Actions |
| Cliente não acessa painel / dados de outra | `anon` sem privilégios; link do agendamento usa token aleatório de 122 bits |
| SQL Injection | só consultas parametrizadas (supabase-js / funções com `search_path = ''`) |
| XSS | React escapa tudo; CSP com *nonce* por requisição; sem `dangerouslySetInnerHTML` |
| CSRF | Server Actions só aceitam POST da mesma origem; cookies `SameSite=Lax` |
| Força bruta | 5 tentativas por e-mail e 10 por IP a cada 15 min (+ limites do Supabase Auth) |
| Sessão | cookie `httpOnly` + `Secure`, token curto renovado no middleware, `getUser()` validado no servidor |
| Validação | Zod no navegador e no servidor + `CHECK` e funções no banco |
| Uploads | tipo real conferido pelo conteúdo, máx. 4 MB, só a proprietária grava no bucket |
| Cabeçalhos | CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy |
| LGPD | coleta mínima (nome, telefone, observação opcional), consentimento explícito, página de privacidade, anonimização de cliente pelo painel, IP guardado só como hash |

---

## 2. Colocar no ar (passo a passo)

### 2.1 Supabase
1. Crie um projeto em [supabase.com](https://supabase.com) (região **South America (São Paulo)**).
2. **SQL Editor** → cole e rode, nesta ordem:
   1. `supabase/migrations/20261126000100_schema.sql`
   2. `supabase/migrations/20261126000200_storage.sql`
   (ou, com a CLI: `supabase link` e `supabase db push`).
3. *(Opcional)* `supabase/seed_catalogo_opcional.sql` — cria os serviços do catálogo **desativados**
   e as regras do salão. Ajuste as durações no painel antes de ativar.
4. **Authentication → Sign In / Providers**:
   - **Desative "Allow new users to sign up"** (ninguém deve conseguir criar conta).
   - Deixe só o provedor **Email** ativo.
5. **Authentication → Users → Add user**: crie o usuário da Patrícia (e-mail + senha forte, 12+ caracteres)
   e marque *Auto Confirm User*.
6. **SQL Editor** — transforme esse usuário em proprietária:
   ```sql
   insert into public.admin_users (user_id, role)
   select id, 'owner' from auth.users where email = 'EMAIL-DA-PATRICIA';
   ```
7. *(Recomendado)* **Authentication → Sessions**: defina "Time-box user sessions" (ex.: 7 dias) e
   "Inactivity timeout" (ex.: 24 h). Em **Authentication → Rate Limits**, mantenha os limites padrão.
8. **Project Settings → API**: copie a **URL**, a chave **anon/publishable** e a **service_role/secret**.

### 2.2 Vercel
1. Suba esta pasta para um repositório no GitHub e importe na Vercel.
2. Em **Settings → Environment Variables**, cadastre (veja `.env.example`):
   `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SITE_URL`, `RATE_LIMIT_SALT`
   (gere o sal com `openssl rand -hex 32`).
3. Deploy. Se usar domínio próprio, configure em **Domains** e atualize `SITE_URL`.
   > Se as imagens forem servidas por um domínio personalizado do Supabase, ajuste `images.remotePatterns` em `next.config.ts`.

### 2.3 Primeiro acesso ao painel (`/admin`)
1. **Configurações:** WhatsApp, Instagram, endereço, textos, foto de capa, regras da agenda.
2. **Horários e bloqueios:** cadastre o expediente (sem isso não há horários no site).
3. **Serviços:** cadastre/ative os serviços com preço e duração.
4. **Galeria:** envie as fotos dos trabalhos (são otimizadas no envio).

Nada de endereço, preço ou horário vem inventado — o site só mostra o que for preenchido no painel.

---

## 3. Desenvolvimento local

```bash
npm install
cp .env.example .env.local   # preencha com um projeto Supabase de desenvolvimento
npm run dev                  # http://localhost:3000
```

### Testes

```bash
# Postgres 15+ local (sem nuvem). O shim simula o ambiente Supabase só para teste.
createdb patricia
psql -d patricia -f supabase/tests/00_supabase_shim.sql
for f in supabase/migrations/*.sql; do psql -d patricia -f "$f"; done
DATABASE_URL="postgres://postgres@localhost/patricia" npm run test:db     # 23 testes de regras, RLS e concorrência

npm run build && npm run test:e2e   # 9 testes ponta a ponta com Chrome (CHROME_PATH, PGHOST)
```

Os testes E2E usam `tests/e2e/gateway.mjs`, um mini-servidor **só para teste** que fala o protocolo do
Supabase (REST/Auth) sobre o Postgres local — o RLS e as funções reais são exercitados de verdade.

Fluxos cobertos: agendamento pela cliente; duas clientes no mesmo horário ao mesmo tempo (no banco e no
navegador); confirmação; pagamento parcial, integral e excedente bloqueado/autorizado; estorno;
pagamentos simultâneos; cancelamento e remarcação (cliente e painel); encaixe manual; prazos de
cancelamento; acesso não autorizado (anônimo, usuária logada sem papel, API direta); força bruta no login;
anonimização LGPD.

Não coberto pelos testes automáticos: envio de imagens ao Storage (depende do Supabase real) — teste
manualmente na primeira configuração.

---

## 4. Pendências da proprietária

O site não inventa dados: estes itens só aparecem depois de preenchidos no painel (a tela **Início** do
painel lista o que ainda falta).

- **Serviços:** o catálogo opcional entra desativado e com duração provisória de 120 min. Confira preço e
  duração de cada procedimento e só então marque "Disponível para agendamento".
- **Horários:** cadastre o expediente em *Horários e bloqueios* (sem isso não há horários no site).
- **Contato:** WhatsApp, Instagram, endereço e link do mapa em *Configurações*.
- **Imagens:** foto de capa, foto do "Sobre mim" e fotos da galeria (com descrição, que vira o texto alternativo).
- **Regras do salão:** numere cada regra (`1.`, `2.`…) e, se quiser, use `Título: texto` para exibi-las como lista.
- **Sinal:** o valor em *Confirmação e sinal* aparece nos serviços, no resumo do agendamento e na confirmação (apenas informativo).

### Avisos
- **Nova solicitação → e-mail para a proprietária** (via [Resend](https://resend.com), opcional). Cadastre na
  Vercel `RESEND_API_KEY` e `NOTIFY_EMAIL` (veja `.env.example`). Sem domínio próprio verificado no Resend, o
  remetente `onboarding@resend.dev` só entrega para o e-mail dono da conta Resend. O envio acontece depois da
  resposta à cliente e nunca impede o agendamento.
- **Pedido recebido → mensagem pronta para a cliente:** no e-mail e no painel, o botão de WhatsApp já abre com o resumo do pedido e o valor do sinal (se configurado em Configurações).
- **Confirmação → WhatsApp em 1 toque para a cliente:** ao confirmar no painel, aparece "Avisar cliente no
  WhatsApp" com a mensagem pronta (dia, horário, código, endereço e link do agendamento).
- **WhatsApp automático (API oficial da Meta, opcional):** com `WHATSAPP_TOKEN` e `WHATSAPP_PHONE_NUMBER_ID`
  configurados, a proprietária recebe cada nova solicitação no `WHATSAPP_OWNER_NUMBER` e a cliente recebe a
  confirmação sozinha ao clicar em **Confirmar** (ou na hora, se a confirmação automática estiver ligada). O painel
  mostra se o envio deu certo; se falhar, o botão de 1 toque continua disponível.

  Modelos a cadastrar no WhatsApp Manager (categoria **Utilidade**, idioma **Português (BR)**):

  `nova_solicitacao`
  ```
  Nova solicitação de horário pelo site.
  Cliente: {{1}}
  Procedimento: {{2}}
  Data: {{3}}
  WhatsApp: {{4}}
  Código: {{5}}
  Confirme no painel: {{6}}
  Aviso automático da agenda online.
  ```

  `agendamento_confirmado`
  ```
  Olá, {{1}}! Seu horário de {{2}} está confirmado para {{3}}.
  Código do agendamento: {{4}}.
  Para acompanhar, remarcar ou cancelar, acesse: {{5}}
  Até breve!
  ```

---

## 5. Estrutura

```
src/app/                 páginas (site, /agendar, /agendamento/[token], /privacidade, /admin/*)
src/app/agendar/actions.ts        ações públicas (com limite de tentativas)
src/app/admin/actions/*.ts        ações do painel (sempre conferem a sessão e o papel)
src/components/          interface (site, agendamento, painel)
src/lib/                 env, clientes Supabase, validação, formatação (fuso America/Sao_Paulo), site.ts (regras e links)
src/middleware.ts        CSP com nonce + renovação de sessão e bloqueio do /admin
supabase/migrations/     esquema, RLS, funções e storage
tests/db, tests/e2e      testes
```
