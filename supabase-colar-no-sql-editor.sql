-- =====================================================================
-- SUPABASE (Patrícia Bianca): cole TUDO no SQL Editor e clique em Run (uma vez só).
-- 1) estrutura  2) fotos  3) duração exibida  4) extras  5) sinal pelo Pix  6) catálogo e dados do perfil
-- =====================================================================

-- =============================================================================
-- Patrícia Bianca · Nail Designer — esquema principal
-- Postgres 15+ / Supabase. Fuso horário de negócio: America/Sao_Paulo.
--
-- Princípios:
--   * Nenhuma tabela é acessível pelo papel "anon". O site público fala com o
--     banco apenas pelo servidor (Next.js), usando funções específicas.
--   * Toda tabela tem RLS ligado. Administradoras são identificadas pela tabela
--     admin_users (papel 'owner' ou 'staff').
--   * Conflito de horário é impedido por EXCLUSION CONSTRAINT — vale inclusive
--     para requisições simultâneas.
--   * Valores pagos são derivados de "payments" por gatilho; ninguém escreve
--     amount_paid diretamente.
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public;

-- -----------------------------------------------------------------------------
-- Tabelas
-- -----------------------------------------------------------------------------

create table public.admin_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  role       text not null default 'owner' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now()
);
comment on table public.admin_users is 'Contas com acesso ao painel. owner = acesso total; staff = agenda sem financeiro/configurações.';

create table public.settings (
  id                       boolean primary key default true check (id),
  business_name            text not null default 'Patrícia Bianca' check (char_length(business_name) between 2 and 80),
  tagline                  text check (char_length(tagline) <= 120),
  about_text               text check (char_length(about_text) <= 2000),
  whatsapp_number          text check (whatsapp_number ~ '^[0-9]{12,13}$'),
  instagram_url            text check (instagram_url ~ '^https://(www\.)?instagram\.com/'),
  address_line             text check (char_length(address_line) <= 200),
  address_details          text check (char_length(address_details) <= 300),
  maps_url                 text check (maps_url ~ '^https://'),
  service_info             text check (char_length(service_info) <= 1000),
  salon_rules              text check (char_length(salon_rules) <= 5000),
  booking_instructions     text check (char_length(booking_instructions) <= 1000),
  hero_image_url           text check (hero_image_url ~ '^https://'),
  about_image_url          text check (about_image_url ~ '^https://'),
  booking_enabled          boolean not null default true,
  auto_confirm             boolean not null default false,
  slot_interval_minutes    integer not null default 30 check (slot_interval_minutes between 5 and 240),
  buffer_minutes           integer not null default 15 check (buffer_minutes between 0 and 240),
  min_advance_hours        integer not null default 12 check (min_advance_hours between 0 and 720),
  max_advance_days         integer not null default 60 check (max_advance_days between 1 and 365),
  allow_client_cancel      boolean not null default true,
  cancel_min_hours         integer not null default 24 check (cancel_min_hours between 0 and 720),
  allow_client_reschedule  boolean not null default true,
  reschedule_min_hours     integer not null default 24 check (reschedule_min_hours between 0 and 720),
  deposit_amount           numeric(10, 2) check (deposit_amount >= 0),
  updated_at               timestamptz not null default now()
);
comment on column public.settings.whatsapp_number is 'Somente dígitos, com DDI 55. Ex.: 5511999999999';

insert into public.settings (id) values (true);

create table public.business_hours (
  id         uuid primary key default gen_random_uuid(),
  weekday    smallint not null check (weekday between 0 and 6), -- 0 = domingo
  start_time time not null,
  end_time   time not null,
  created_at timestamptz not null default now(),
  check (start_time < end_time)
);
create index business_hours_weekday_idx on public.business_hours (weekday, start_time);

create table public.schedule_blocks (
  id         uuid primary key default gen_random_uuid(),
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  reason     text check (char_length(reason) <= 200),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index schedule_blocks_range_idx on public.schedule_blocks using gist (tstzrange(starts_at, ends_at, '[)'));

create table public.services (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (char_length(btrim(name)) between 2 and 80),
  description      text check (char_length(description) <= 1000),
  price            numeric(10, 2) not null check (price >= 0 and price <= 100000),
  duration_minutes integer not null check (duration_minutes between 5 and 720),
  image_url        text check (image_url ~ '^https://'),
  is_active        boolean not null default true,
  display_order    integer not null default 0,
  archived_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table public.clients (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (char_length(btrim(name)) between 2 and 80),
  phone          text unique check (phone ~ '^[0-9]{10,11}$'), -- DDD + número, sem DDI
  internal_notes text check (char_length(internal_notes) <= 2000),
  anonymized_at  timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
comment on column public.clients.phone is 'Normalizado: só dígitos, DDD + número (10 ou 11). Único → evita cadastros duplicados.';
create index clients_name_idx on public.clients (lower(name));

create table public.appointments (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null unique check (code ~ '^PB-[A-Z0-9]{6}$'),
  public_token       uuid not null unique default gen_random_uuid(),
  client_id          uuid not null references public.clients (id) on delete restrict,
  booked_name        text not null check (char_length(btrim(booked_name)) between 2 and 80),
  service_id         uuid not null references public.services (id) on delete restrict,
  service_name       text not null,
  duration_minutes   integer not null check (duration_minutes between 5 and 720),
  buffer_minutes     integer not null default 0 check (buffer_minutes between 0 and 240),
  starts_at          timestamptz not null,
  ends_at            timestamptz not null,
  occupied           tstzrange not null,
  status             text not null default 'pending'
                     check (status in ('pending', 'confirmed', 'completed', 'cancelled', 'no_show')),
  total_price        numeric(10, 2) not null check (total_price >= 0),
  amount_paid        numeric(10, 2) not null default 0 check (amount_paid >= 0),
  payment_status     text generated always as (
                       case
                         when amount_paid >= total_price then 'paid'
                         when amount_paid > 0 then 'partial'
                         else 'pending'
                       end) stored,
  client_notes       text check (char_length(client_notes) <= 500),
  internal_notes     text check (char_length(internal_notes) <= 2000),
  source             text not null default 'online' check (source in ('online', 'admin')),
  consent_at         timestamptz,
  confirmed_at       timestamptz,
  completed_at       timestamptz,
  cancelled_at       timestamptz,
  cancelled_by       text check (cancelled_by in ('client', 'admin')),
  cancel_reason      text check (char_length(cancel_reason) <= 300),
  reschedule_count   integer not null default 0,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  -- Impede DOIS agendamentos ativos ocupando o mesmo intervalo (inclui o
  -- tempo de preparo/intervalo após o atendimento). Atômico no Postgres.
  constraint appointments_no_overlap
    exclude using gist (occupied with &&)
    where (status in ('pending', 'confirmed', 'completed'))
);
create index appointments_starts_idx on public.appointments (starts_at);
create index appointments_client_idx on public.appointments (client_id, starts_at desc);
create index appointments_status_idx on public.appointments (status, starts_at);

create table public.payments (
  id                         uuid primary key default gen_random_uuid(),
  appointment_id             uuid not null references public.appointments (id) on delete restrict,
  amount                     numeric(10, 2) not null check (amount > 0 and amount <= 100000),
  paid_on                    date not null,
  method                     text not null check (method in ('pix', 'dinheiro', 'cartao', 'outro')),
  notes                      text check (char_length(notes) <= 300),
  overpayment_authorized     boolean not null default false,
  override_reason            text check (char_length(override_reason) <= 300),
  created_by                 uuid default auth.uid(),
  created_at                 timestamptz not null default now(),
  voided_at                  timestamptz,
  voided_by                  uuid,
  void_reason                text check (char_length(void_reason) <= 300),
  check (not overpayment_authorized or char_length(btrim(coalesce(override_reason, ''))) >= 5),
  check ((voided_at is null) = (void_reason is null))
);
create index payments_appointment_idx on public.payments (appointment_id, created_at);
create index payments_paid_on_idx on public.payments (paid_on) where voided_at is null;

create table public.gallery_images (
  id            uuid primary key default gen_random_uuid(),
  image_url     text not null check (image_url ~ '^https://'),
  storage_path  text,
  alt_text      text check (char_length(alt_text) <= 160),
  is_published  boolean not null default true,
  display_order integer not null default 0,
  created_at    timestamptz not null default now()
);

create table public.audit_log (
  id          bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id    uuid,
  actor_email text,
  action      text not null,
  entity      text not null,
  entity_id   text,
  details     jsonb,
  old_data    jsonb,
  new_data    jsonb
);
create index audit_log_entity_idx on public.audit_log (entity, entity_id, occurred_at desc);
create index audit_log_time_idx on public.audit_log (occurred_at desc);

create table private.rate_limits (
  key          text primary key,
  window_start timestamptz not null,
  hits         integer not null
);

-- -----------------------------------------------------------------------------
-- Funções auxiliares (schema private — não exposto pela API)
-- -----------------------------------------------------------------------------

create or replace function private.admin_role()
returns text language sql stable security definer set search_path = '' as $$
  select role from public.admin_users where user_id = auth.uid()
$$;

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid())
$$;

create or replace function private.is_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid() and role = 'owner')
$$;

create or replace function private.require_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
end $$;

create or replace function private.require_owner()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_owner() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
end $$;

create or replace function private.log_action(p_action text, p_entity text, p_entity_id text, p_details jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, actor_email, action, entity, entity_id, details)
  values (auth.uid(), auth.jwt() ->> 'email', p_action, p_entity, p_entity_id, p_details)
$$;

-- Normaliza telefone brasileiro: mantém só dígitos e remove DDI 55.
create or replace function private.normalize_phone(p_phone text)
returns text language plpgsql immutable set search_path = '' as $$
declare d text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if length(d) in (12, 13) and left(d, 2) = '55' then d := substr(d, 3); end if;
  if length(d) not in (10, 11) then return null; end if;
  return d;
end $$;

create or replace function private.new_booking_code()
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text;
begin
  loop
    c := 'PB-';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.appointments where code = c);
  end loop;
  return c;
end $$;

-- Limite de requisições (janela fixa). Retorna true se a requisição é permitida.
create or replace function private.hit_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_hits integer;
begin
  insert into private.rate_limits as r (key, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key) do update
    set hits = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
        window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into v_hits;
  -- limpeza oportunista
  if random() < 0.02 then
    delete from private.rate_limits where window_start < now() - interval '1 day';
  end if;
  return v_hits <= p_limit;
end $$;

-- Gera os inícios de horário livres para um serviço em uma data (fuso SP).
-- p_enforce_window = false ignora antecedência mínima/máxima (uso administrativo).
create or replace function private.compute_slots(
  p_service_id uuid,
  p_date date,
  p_exclude uuid default null,
  p_enforce_window boolean default true
) returns setof timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare
  tz constant text := 'America/Sao_Paulo';
  s public.settings%rowtype;
  v_duration integer;
  h record;
  t timestamptz;
  v_close timestamptz;
  v_min timestamptz;
  v_max timestamptz;
begin
  select * into s from public.settings where id;
  select duration_minutes into v_duration
    from public.services
   where id = p_service_id and is_active and archived_at is null;
  if v_duration is null then return; end if;
  if p_enforce_window and not s.booking_enabled then return; end if;

  v_min := case when p_enforce_window then now() + make_interval(hours => s.min_advance_hours) else now() end;
  v_max := case when p_enforce_window then now() + make_interval(days => s.max_advance_days) else 'infinity'::timestamptz end;

  for h in
    select start_time, end_time from public.business_hours
     where weekday = extract(dow from p_date)::int
     order by start_time
  loop
    t := (p_date + h.start_time) at time zone tz;
    v_close := (p_date + h.end_time) at time zone tz;
    while t + make_interval(mins => v_duration) <= v_close loop
      if t >= v_min and t <= v_max
         and not exists (
           select 1 from public.appointments a
            where a.status in ('pending', 'confirmed', 'completed')
              and (p_exclude is null or a.id <> p_exclude)
              and a.occupied && tstzrange(t, t + make_interval(mins => v_duration + s.buffer_minutes), '[)'))
         and not exists (
           select 1 from public.schedule_blocks b
            where tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(t, t + make_interval(mins => v_duration), '[)'))
      then
        return next t;
      end if;
      t := t + make_interval(mins => s.slot_interval_minutes);
    end loop;
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- Gatilhos
-- -----------------------------------------------------------------------------

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger services_touch before update on public.services for each row execute function private.touch_updated_at();
create trigger clients_touch  before update on public.clients  for each row execute function private.touch_updated_at();
create trigger settings_touch before update on public.settings for each row execute function private.touch_updated_at();

-- Intervalos de funcionamento não podem se sobrepor no mesmo dia.
create or replace function private.check_business_hours()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from public.business_hours b
     where b.weekday = new.weekday and b.id <> new.id
       and b.start_time < new.end_time and new.start_time < b.end_time
  ) then
    raise exception 'HOURS_OVERLAP' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger business_hours_check before insert or update on public.business_hours
  for each row execute function private.check_business_hours();

create or replace function private.appointments_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.ends_at  := new.starts_at + make_interval(mins => new.duration_minutes);
  new.occupied := tstzrange(new.starts_at, new.ends_at + make_interval(mins => new.buffer_minutes), '[)');
  new.updated_at := now();

  if tg_op = 'INSERT' then
    new.amount_paid := 0;
  else
    if new.amount_paid is distinct from old.amount_paid
       and coalesce(current_setting('app.payment_recalc', true), '') <> 'on' then
      raise exception 'AMOUNT_PAID_IS_DERIVED' using errcode = 'P0001';
    end if;
    if new.total_price is distinct from old.total_price and new.total_price < new.amount_paid then
      raise exception 'TOTAL_BELOW_PAID' using errcode = 'P0001';
    end if;
    if new.code is distinct from old.code or new.public_token is distinct from old.public_token then
      raise exception 'IMMUTABLE_FIELD' using errcode = 'P0001';
    end if;
  end if;

  if new.status = 'confirmed' and new.confirmed_at is null then new.confirmed_at := now(); end if;
  if new.status = 'completed' and new.completed_at is null then new.completed_at := now(); end if;
  if new.status = 'cancelled' and new.cancelled_at is null then new.cancelled_at := now(); end if;
  if new.status <> 'cancelled' then
    new.cancelled_at := null; new.cancelled_by := null; new.cancel_reason := null;
  end if;
  return new;
end $$;
create trigger appointments_before_write before insert or update on public.appointments
  for each row execute function private.appointments_before_write();

-- Pagamentos: valida contra o total (com bloqueio da linha do agendamento,
-- serializando registros simultâneos).
create or replace function private.payments_before_insert()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_total numeric(10, 2);
  v_paid  numeric(10, 2);
begin
  select total_price into v_total from public.appointments where id = new.appointment_id for update;
  if v_total is null then
    raise exception 'APPOINTMENT_NOT_FOUND' using errcode = 'P0001';
  end if;
  select coalesce(sum(amount), 0) into v_paid
    from public.payments where appointment_id = new.appointment_id and voided_at is null;
  if v_paid + new.amount > v_total and not new.overpayment_authorized then
    raise exception 'OVERPAYMENT' using errcode = 'P0001',
      detail = format('restante=%s', v_total - v_paid);
  end if;
  if v_paid + new.amount <= v_total then
    new.overpayment_authorized := false;
    new.override_reason := null;
  end if;
  new.voided_at := null; new.voided_by := null; new.void_reason := null;
  new.created_at := now();
  return new;
end $$;
create trigger payments_before_insert before insert on public.payments
  for each row execute function private.payments_before_insert();

-- Pagamentos são imutáveis: só é permitido estornar (anular) uma vez.
create or replace function private.payments_before_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.voided_at is not null then
    raise exception 'PAYMENT_ALREADY_VOIDED' using errcode = 'P0001';
  end if;
  if (new.appointment_id, new.amount, new.paid_on, new.method, new.notes, new.overpayment_authorized,
      new.override_reason, new.created_by, new.created_at)
     is distinct from
     (old.appointment_id, old.amount, old.paid_on, old.method, old.notes, old.overpayment_authorized,
      old.override_reason, old.created_by, old.created_at) then
    raise exception 'PAYMENT_IMMUTABLE' using errcode = 'P0001';
  end if;
  if new.voided_at is null or char_length(btrim(coalesce(new.void_reason, ''))) < 5 then
    raise exception 'VOID_REASON_REQUIRED' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger payments_before_update before update on public.payments
  for each row execute function private.payments_before_update();

create or replace function private.forbid_delete()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'DELETE_NOT_ALLOWED' using errcode = 'P0001';
end $$;
create trigger payments_no_delete before delete on public.payments
  for each row execute function private.forbid_delete();
create trigger audit_no_update before update or delete on public.audit_log
  for each row execute function private.forbid_delete();

create or replace function private.payments_after_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('app.payment_recalc', 'on', true);
  update public.appointments a
     set amount_paid = (select coalesce(sum(p.amount), 0) from public.payments p
                         where p.appointment_id = a.id and p.voided_at is null)
   where a.id = new.appointment_id;
  perform set_config('app.payment_recalc', 'off', true);
  return null;
end $$;
create trigger payments_after_write after insert or update on public.payments
  for each row execute function private.payments_after_write();

-- Auditoria genérica (dados antes/depois).
create or replace function private.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  j_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  j_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  noise constant text[] := array['updated_at', 'amount_paid', 'payment_status'];
begin
  if tg_op = 'UPDATE' and (j_old - noise) = (j_new - noise) then
    return null; -- só recálculo automático; o pagamento em si já é auditado
  end if;
  insert into public.audit_log (actor_id, actor_email, action, entity, entity_id, old_data, new_data)
  values (auth.uid(), auth.jwt() ->> 'email', lower(tg_op), tg_table_name,
          coalesce(coalesce(j_new, j_old) ->> 'id', coalesce(j_new, j_old) ->> 'user_id'),
          j_old, j_new);
  return null;
end $$;

create trigger audit_appointments after insert or update or delete on public.appointments for each row execute function private.audit_row();
create trigger audit_payments     after insert or update or delete on public.payments     for each row execute function private.audit_row();
create trigger audit_services     after insert or update or delete on public.services     for each row execute function private.audit_row();
create trigger audit_clients      after insert or update or delete on public.clients      for each row execute function private.audit_row();
create trigger audit_settings     after update on public.settings for each row execute function private.audit_row();
create trigger audit_hours        after insert or update or delete on public.business_hours  for each row execute function private.audit_row();
create trigger audit_blocks       after insert or update or delete on public.schedule_blocks for each row execute function private.audit_row();
create trigger audit_admins       after insert or update or delete on public.admin_users     for each row execute function private.audit_row();
create trigger audit_gallery      after insert or update or delete on public.gallery_images  for each row execute function private.audit_row();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.admin_users     enable row level security;
alter table public.settings        enable row level security;
alter table public.business_hours  enable row level security;
alter table public.schedule_blocks enable row level security;
alter table public.services        enable row level security;
alter table public.clients         enable row level security;
alter table public.appointments    enable row level security;
alter table public.payments        enable row level security;
alter table public.gallery_images  enable row level security;
alter table public.audit_log       enable row level security;
alter table private.rate_limits    enable row level security;

-- Nada para anon. Privilégios explícitos para authenticated (RLS decide o resto).
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on public.admin_users to authenticated;
grant select, update on public.settings to authenticated;
grant select, insert, update, delete on public.business_hours, public.schedule_blocks,
  public.services, public.gallery_images to authenticated;
grant select, insert, update on public.clients to authenticated;
grant select on public.appointments, public.payments, public.audit_log to authenticated;

grant usage on schema private to authenticated;

-- Leitura do conteúdo público pelo servidor (chave secreta / service_role).
-- Explícito porque projetos novos do Supabase podem não conceder acesso automático às tabelas.
grant usage on schema public to service_role;
grant select on public.settings, public.services, public.gallery_images, public.business_hours to service_role;

create policy admin_users_self on public.admin_users for select to authenticated
  using (user_id = auth.uid() or private.is_owner());

create policy settings_read on public.settings for select to authenticated using (private.is_admin());
create policy settings_write on public.settings for update to authenticated
  using (private.is_owner()) with check (private.is_owner());

create policy hours_read on public.business_hours for select to authenticated using (private.is_admin());
create policy hours_write on public.business_hours for all to authenticated
  using (private.is_owner()) with check (private.is_owner());
create policy blocks_all on public.schedule_blocks for all to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy services_read on public.services for select to authenticated using (private.is_admin());
create policy services_write on public.services for all to authenticated
  using (private.is_owner()) with check (private.is_owner());
create policy gallery_read on public.gallery_images for select to authenticated using (private.is_admin());
create policy gallery_write on public.gallery_images for all to authenticated
  using (private.is_owner()) with check (private.is_owner());
create policy clients_read on public.clients for select to authenticated using (private.is_admin());
create policy clients_insert on public.clients for insert to authenticated with check (private.is_admin());
create policy clients_update on public.clients for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy appointments_read on public.appointments for select to authenticated using (private.is_admin());
create policy payments_read on public.payments for select to authenticated using (private.is_owner());
create policy audit_read on public.audit_log for select to authenticated using (private.is_owner());
-- (appointments / payments só mudam via funções abaixo; audit_log só via gatilhos)

-- Resumo por cliente (respeita o RLS de quem consulta: security_invoker)
create view public.client_summaries with (security_invoker = true) as
select
  c.id, c.name, c.phone, c.internal_notes, c.created_at, c.anonymized_at,
  count(a.id) filter (where a.status <> 'cancelled')                          as appointments_count,
  count(a.id) filter (where a.status = 'completed')                           as completed_count,
  coalesce(sum(a.amount_paid), 0)                                             as total_paid,
  coalesce(sum(greatest(a.total_price - a.amount_paid, 0))
           filter (where a.status in ('confirmed', 'completed')), 0)          as total_pending,
  max(a.starts_at) filter (where a.status = 'completed')                      as last_visit,
  min(a.starts_at) filter (where a.status in ('pending', 'confirmed') and a.starts_at > now()) as next_visit
from public.clients c
left join public.appointments a on a.client_id = c.id
group by c.id;

revoke all on public.client_summaries from anon, authenticated;
grant select on public.client_summaries to authenticated;

-- -----------------------------------------------------------------------------
-- Funções públicas (chamadas SOMENTE pelo servidor com service_role)
-- -----------------------------------------------------------------------------

create or replace function public.check_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean language sql volatile security definer set search_path = '' as $$
  select private.hit_rate_limit(p_key, p_limit, p_window_seconds)
$$;

create or replace function public.get_available_slots(p_service_id uuid, p_date date)
returns table (slot_start timestamptz) language sql stable security definer set search_path = '' as $$
  select private.compute_slots(p_service_id, p_date)
$$;

create or replace function public.get_available_days(p_service_id uuid, p_from date, p_days integer default 45)
returns table (day date, slots integer) language plpgsql stable security definer set search_path = '' as $$
declare d date;
begin
  if p_days < 1 or p_days > 120 then raise exception 'INVALID_RANGE' using errcode = 'P0001'; end if;
  for i in 0..p_days - 1 loop
    d := p_from + i;
    day := d;
    select count(*)::int into slots from private.compute_slots(p_service_id, d);
    if slots > 0 then return next; end if;
  end loop;
end $$;

create or replace function public.create_booking(
  p_service_id uuid,
  p_starts_at timestamptz,
  p_name text,
  p_phone text,
  p_notes text,
  p_consent boolean
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.settings%rowtype;
  v_service public.services%rowtype;
  v_phone text := private.normalize_phone(p_phone);
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_client_id uuid;
  v_appt public.appointments%rowtype;
begin
  select * into s from public.settings where id;
  if not s.booking_enabled then raise exception 'BOOKING_DISABLED' using errcode = 'P0001'; end if;
  if p_consent is not true then raise exception 'CONSENT_REQUIRED' using errcode = 'P0001'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then raise exception 'INVALID_NAME' using errcode = 'P0001'; end if;
  if v_phone is null then raise exception 'INVALID_PHONE' using errcode = 'P0001'; end if;
  if v_notes is not null and char_length(v_notes) > 500 then raise exception 'INVALID_NOTES' using errcode = 'P0001'; end if;

  select * into v_service from public.services where id = p_service_id and is_active and archived_at is null;
  if not found then raise exception 'SERVICE_UNAVAILABLE' using errcode = 'P0001'; end if;

  if not exists (
    select 1 from private.compute_slots(p_service_id, (p_starts_at at time zone 'America/Sao_Paulo')::date) x
     where x = p_starts_at
  ) then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end if;

  insert into public.clients (name, phone) values (v_name, v_phone)
  on conflict (phone) do update set updated_at = now()
  returning id into v_client_id;

  if (select count(*) from public.appointments
       where client_id = v_client_id and status in ('pending', 'confirmed') and starts_at > now()) >= 3 then
    raise exception 'TOO_MANY_ACTIVE' using errcode = 'P0001';
  end if;

  begin
    insert into public.appointments (
      code, client_id, booked_name, service_id, service_name, duration_minutes, buffer_minutes,
      starts_at, ends_at, occupied, status, total_price, client_notes, source, consent_at)
    values (
      private.new_booking_code(), v_client_id, v_name, v_service.id, v_service.name,
      v_service.duration_minutes, s.buffer_minutes, p_starts_at, p_starts_at, tstzrange(p_starts_at, p_starts_at, '[]'),
      case when s.auto_confirm then 'confirmed' else 'pending' end,
      v_service.price, v_notes, 'online', now())
    returning * into v_appt;
  exception when exclusion_violation then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end;

  return jsonb_build_object('token', v_appt.public_token, 'code', v_appt.code, 'status', v_appt.status);
end $$;

-- Dados do agendamento para a própria cliente (acesso por token secreto).
create or replace function public.get_booking(p_token uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  a public.appointments%rowtype;
  s public.settings%rowtype;
  v_active boolean;
begin
  select * into a from public.appointments where public_token = p_token;
  if not found then return null; end if;
  select * into s from public.settings where id;
  v_active := a.status in ('pending', 'confirmed') and a.starts_at > now();
  return jsonb_build_object(
    'code', a.code,
    'name', split_part(a.booked_name, ' ', 1),
    'service_name', a.service_name,
    'service_id', a.service_id,
    'starts_at', a.starts_at,
    'ends_at', a.ends_at,
    'duration_minutes', a.duration_minutes,
    'total_price', a.total_price,
    'status', a.status,
    'can_cancel', v_active and s.allow_client_cancel
                  and a.starts_at - now() >= make_interval(hours => s.cancel_min_hours),
    'can_reschedule', v_active and s.allow_client_reschedule
                  and a.starts_at - now() >= make_interval(hours => s.reschedule_min_hours),
    'cancel_min_hours', s.cancel_min_hours,
    'reschedule_min_hours', s.reschedule_min_hours
  );
end $$;

create or replace function public.cancel_booking(p_token uuid, p_reason text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  a public.appointments%rowtype;
  s public.settings%rowtype;
begin
  select * into s from public.settings where id;
  select * into a from public.appointments where public_token = p_token for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if not s.allow_client_cancel then raise exception 'CANCEL_NOT_ALLOWED' using errcode = 'P0001'; end if;
  if a.status not in ('pending', 'confirmed') or a.starts_at <= now() then
    raise exception 'CANCEL_NOT_ALLOWED' using errcode = 'P0001';
  end if;
  if a.starts_at - now() < make_interval(hours => s.cancel_min_hours) then
    raise exception 'CANCEL_TOO_LATE' using errcode = 'P0001';
  end if;
  update public.appointments
     set status = 'cancelled', cancelled_by = 'client',
         cancel_reason = left(nullif(btrim(coalesce(p_reason, '')), ''), 300)
   where id = a.id;
  return public.get_booking(p_token);
end $$;

create or replace function public.reschedule_booking(p_token uuid, p_new_start timestamptz)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  a public.appointments%rowtype;
  s public.settings%rowtype;
begin
  select * into s from public.settings where id;
  select * into a from public.appointments where public_token = p_token for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if not s.allow_client_reschedule then raise exception 'RESCHEDULE_NOT_ALLOWED' using errcode = 'P0001'; end if;
  if a.status not in ('pending', 'confirmed') or a.starts_at <= now() then
    raise exception 'RESCHEDULE_NOT_ALLOWED' using errcode = 'P0001';
  end if;
  if a.starts_at - now() < make_interval(hours => s.reschedule_min_hours) then
    raise exception 'RESCHEDULE_TOO_LATE' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from private.compute_slots(a.service_id, (p_new_start at time zone 'America/Sao_Paulo')::date, a.id) x
     where x = p_new_start
  ) then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end if;
  begin
    update public.appointments
       set starts_at = p_new_start,
           status = case when s.auto_confirm then 'confirmed' else 'pending' end,
           confirmed_at = case when s.auto_confirm then now() else null end,
           reschedule_count = reschedule_count + 1
     where id = a.id;
  exception when exclusion_violation then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end;
  return public.get_booking(p_token);
end $$;

-- -----------------------------------------------------------------------------
-- Funções administrativas (usuário logado + verificação de papel)
-- -----------------------------------------------------------------------------

create or replace function public.am_i_admin()
returns text language sql stable security definer set search_path = '' as $$
  select private.admin_role()
$$;

create or replace function public.admin_available_slots(p_service_id uuid, p_date date, p_exclude uuid default null)
returns table (slot_start timestamptz) language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select private.compute_slots(p_service_id, p_date, p_exclude, false);
end $$;

create or replace function public.admin_create_appointment(
  p_service_id uuid,
  p_starts_at timestamptz,
  p_client_id uuid,
  p_name text,
  p_phone text,
  p_total_price numeric,
  p_confirmed boolean,
  p_internal_notes text,
  p_ignore_rules boolean
) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.settings%rowtype;
  v_service public.services%rowtype;
  v_client public.clients%rowtype;
  v_phone text;
  v_id uuid;
begin
  perform private.require_admin();
  select * into s from public.settings where id;
  select * into v_service from public.services where id = p_service_id and archived_at is null;
  if not found then raise exception 'SERVICE_UNAVAILABLE' using errcode = 'P0001'; end if;

  if p_client_id is not null then
    select * into v_client from public.clients where id = p_client_id and anonymized_at is null;
    if not found then raise exception 'CLIENT_NOT_FOUND' using errcode = 'P0001'; end if;
  else
    v_phone := private.normalize_phone(p_phone);
    if v_phone is null then raise exception 'INVALID_PHONE' using errcode = 'P0001'; end if;
    if char_length(btrim(coalesce(p_name, ''))) < 2 then raise exception 'INVALID_NAME' using errcode = 'P0001'; end if;
    insert into public.clients (name, phone) values (btrim(p_name), v_phone)
    on conflict (phone) do update set updated_at = now()
    returning * into v_client;
  end if;

  if p_ignore_rules is not true and not exists (
    select 1 from private.compute_slots(p_service_id, (p_starts_at at time zone 'America/Sao_Paulo')::date, null, false) x
     where x = p_starts_at
  ) then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end if;
  if p_total_price is not null and (p_total_price < 0 or p_total_price > 100000) then
    raise exception 'INVALID_PRICE' using errcode = 'P0001';
  end if;

  begin
    insert into public.appointments (
      code, client_id, booked_name, service_id, service_name, duration_minutes, buffer_minutes,
      starts_at, ends_at, occupied, status, total_price, internal_notes, source)
    values (
      private.new_booking_code(), v_client.id, v_client.name, v_service.id, v_service.name,
      v_service.duration_minutes, s.buffer_minutes, p_starts_at, p_starts_at, tstzrange(p_starts_at, p_starts_at, '[]'),
      case when p_confirmed then 'confirmed' else 'pending' end,
      coalesce(p_total_price, v_service.price), nullif(btrim(coalesce(p_internal_notes, '')), ''), 'admin')
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end;
  return v_id;
end $$;

create or replace function public.admin_set_status(p_id uuid, p_status text, p_reason text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare a public.appointments%rowtype;
begin
  perform private.require_admin();
  if p_status not in ('pending', 'confirmed', 'completed', 'cancelled', 'no_show') then
    raise exception 'INVALID_STATUS' using errcode = 'P0001';
  end if;
  select * into a from public.appointments where id = p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if a.status = p_status then return; end if;
  begin
    update public.appointments
       set status = p_status,
           cancelled_by = case when p_status = 'cancelled' then 'admin' end,
           cancel_reason = case when p_status = 'cancelled' then left(nullif(btrim(coalesce(p_reason, '')), ''), 300) end
     where id = p_id;
  exception when exclusion_violation then
    -- reativar um horário que já foi ocupado por outra cliente
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end;
  perform private.log_action('status_change', 'appointments', p_id::text,
    jsonb_build_object('from', a.status, 'to', p_status, 'reason', p_reason));
end $$;

create or replace function public.admin_reschedule(p_id uuid, p_new_start timestamptz, p_ignore_rules boolean default false)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare a public.appointments%rowtype;
begin
  perform private.require_admin();
  select * into a from public.appointments where id = p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if a.status in ('cancelled', 'no_show') then raise exception 'RESCHEDULE_NOT_ALLOWED' using errcode = 'P0001'; end if;
  if p_ignore_rules is not true and not exists (
    select 1 from private.compute_slots(a.service_id, (p_new_start at time zone 'America/Sao_Paulo')::date, a.id, false) x
     where x = p_new_start
  ) then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end if;
  begin
    update public.appointments
       set starts_at = p_new_start, reschedule_count = reschedule_count + 1
     where id = p_id;
  exception when exclusion_violation then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end;
  perform private.log_action('reschedule', 'appointments', p_id::text,
    jsonb_build_object('from', a.starts_at, 'to', p_new_start));
end $$;

create or replace function public.admin_update_appointment(p_id uuid, p_total_price numeric, p_internal_notes text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_total_price is not null and not private.is_owner() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_total_price is not null and (p_total_price < 0 or p_total_price > 100000) then
    raise exception 'INVALID_PRICE' using errcode = 'P0001';
  end if;
  update public.appointments
     set total_price = coalesce(p_total_price, total_price),
         internal_notes = nullif(btrim(coalesce(p_internal_notes, '')), '')
   where id = p_id;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
end $$;

create or replace function public.admin_register_payment(
  p_appointment_id uuid,
  p_amount numeric,
  p_paid_on date,
  p_method text,
  p_notes text,
  p_authorize_overpayment boolean default false,
  p_override_reason text default null
) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.require_owner();
  if p_amount is null or p_amount <= 0 or p_amount > 100000 then raise exception 'INVALID_AMOUNT' using errcode = 'P0001'; end if;
  if p_paid_on is null or p_paid_on > (now() at time zone 'America/Sao_Paulo')::date + 1 then
    raise exception 'INVALID_DATE' using errcode = 'P0001';
  end if;
  if p_authorize_overpayment and char_length(btrim(coalesce(p_override_reason, ''))) < 5 then
    raise exception 'OVERRIDE_REASON_REQUIRED' using errcode = 'P0001';
  end if;
  insert into public.payments (appointment_id, amount, paid_on, method, notes, overpayment_authorized, override_reason, created_by)
  values (p_appointment_id, round(p_amount, 2), p_paid_on, p_method,
          nullif(btrim(coalesce(p_notes, '')), ''), coalesce(p_authorize_overpayment, false),
          nullif(btrim(coalesce(p_override_reason, '')), ''), auth.uid())
  returning id into v_id;

  perform private.log_action(
    case when (select overpayment_authorized from public.payments where id = v_id)
         then 'overpayment_authorized' else 'payment_registered' end,
    'payments', v_id::text,
    jsonb_build_object('appointment_id', p_appointment_id, 'amount', p_amount, 'method', p_method,
                       'paid_on', p_paid_on, 'override_reason', p_override_reason));
  return v_id;
end $$;

create or replace function public.admin_void_payment(p_payment_id uuid, p_reason text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_appt uuid;
  v_amount numeric;
begin
  perform private.require_owner();
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'VOID_REASON_REQUIRED' using errcode = 'P0001';
  end if;
  update public.payments
     set voided_at = now(), voided_by = auth.uid(), void_reason = btrim(p_reason)
   where id = p_payment_id
  returning appointment_id, amount into v_appt, v_amount;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  perform private.log_action('payment_voided', 'payments', p_payment_id::text,
    jsonb_build_object('reason', p_reason, 'appointment_id', v_appt, 'amount', v_amount));
end $$;

-- LGPD: anonimiza a cliente mantendo os registros financeiros.
create or replace function public.admin_anonymize_client(p_client_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.require_owner();
  if exists (select 1 from public.appointments
              where client_id = p_client_id and status in ('pending', 'confirmed') and starts_at > now()) then
    raise exception 'CLIENT_HAS_FUTURE_APPOINTMENTS' using errcode = 'P0001';
  end if;
  update public.clients
     set name = 'Cliente anonimizada', phone = null, internal_notes = null, anonymized_at = now()
   where id = p_client_id;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  update public.appointments
     set booked_name = 'Cliente anonimizada', client_notes = null
   where client_id = p_client_id;
  perform private.log_action('client_anonymized', 'clients', p_client_id::text, null);
end $$;

-- Indicadores do painel. Financeiro só para owner.
create or replace function public.admin_dashboard(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  tz constant text := 'America/Sao_Paulo';
  v_from timestamptz := p_from::timestamp at time zone tz;
  v_to   timestamptz := (p_to + 1)::timestamp at time zone tz;
  v_today date := (now() at time zone tz)::date;
  v_owner boolean := private.is_owner();
  r jsonb;
begin
  perform private.require_admin();
  select jsonb_build_object(
    'today_count', (select count(*) from public.appointments
                     where status in ('pending', 'confirmed', 'completed')
                       and starts_at >= v_today::timestamp at time zone tz
                       and starts_at < (v_today + 1)::timestamp at time zone tz),
    'pending_approval', (select count(*) from public.appointments where status = 'pending' and starts_at > now()),
    'clients_total', (select count(*) from public.clients where anonymized_at is null),
    'clients_in_period', (select count(distinct client_id) from public.appointments
                           where status <> 'cancelled' and starts_at >= v_from and starts_at < v_to),
    'completed_count', (select count(*) from public.appointments
                         where status = 'completed' and starts_at >= v_from and starts_at < v_to),
    'appointments_count', (select count(*) from public.appointments
                            where status in ('pending', 'confirmed', 'completed') and starts_at >= v_from and starts_at < v_to),
    'expected_revenue', case when v_owner then (select coalesce(sum(total_price), 0) from public.appointments
                            where status in ('pending', 'confirmed', 'completed') and starts_at >= v_from and starts_at < v_to) end,
    'received', case when v_owner then (select coalesce(sum(p.amount), 0) from public.payments p
                            where p.voided_at is null and p.paid_on between p_from and p_to) end,
    'outstanding', case when v_owner then (select coalesce(sum(greatest(total_price - amount_paid, 0)), 0) from public.appointments
                            where status in ('pending', 'confirmed', 'completed') and starts_at >= v_from and starts_at < v_to) end,
    'outstanding_all', case when v_owner then (select coalesce(sum(greatest(total_price - amount_paid, 0)), 0) from public.appointments
                            where status in ('confirmed', 'completed')) end
  ) into r;
  return r;
end $$;

-- -----------------------------------------------------------------------------
-- Permissões de execução (por padrão o Supabase libera tudo para anon)
-- -----------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

-- usados dentro das políticas RLS
grant execute on function private.is_admin(), private.is_owner() to authenticated;

-- fluxo público: apenas o servidor (service_role)
grant execute on function
  public.check_rate_limit(text, integer, integer),
  public.get_available_slots(uuid, date),
  public.get_available_days(uuid, date, integer),
  public.create_booking(uuid, timestamptz, text, text, text, boolean),
  public.get_booking(uuid),
  public.cancel_booking(uuid, text),
  public.reschedule_booking(uuid, timestamptz)
to service_role;

-- painel: usuário logado (cada função verifica o papel)
grant execute on function
  public.am_i_admin(),
  public.admin_available_slots(uuid, date, uuid),
  public.admin_create_appointment(uuid, timestamptz, uuid, text, text, numeric, boolean, text, boolean),
  public.admin_set_status(uuid, text, text),
  public.admin_reschedule(uuid, timestamptz, boolean),
  public.admin_update_appointment(uuid, numeric, text),
  public.admin_register_payment(uuid, numeric, date, text, text, boolean, text),
  public.admin_void_payment(uuid, text),
  public.admin_anonymize_client(uuid),
  public.admin_dashboard(date, date)
to authenticated;

-- funções novas não devem nascer executáveis por anon
alter default privileges in schema public revoke execute on functions from public, anon;


-- Bucket público de imagens (galeria, serviços, capa).
-- Leitura pública via URL; escrita só pela proprietária.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy media_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and private.is_owner());
create policy media_owner_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and private.is_owner())
  with check (bucket_id = 'media' and private.is_owner());
create policy media_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and private.is_owner());


-- Duração exibida para a cliente (ex.: "2h30 a 3h").
-- Apenas texto de exibição: a agenda continua reservando duration_minutes
-- (cadastre ali o tempo MÁXIMO do procedimento para não encavalar horários).
alter table public.services
  add column if not exists duration_label text
  check (duration_label is null or char_length(btrim(duration_label)) between 1 and 40);

comment on column public.services.duration_label is
  'Texto opcional exibido no site no lugar da duração (ex.: "2h30 a 3h"). Não altera a reserva na agenda.';


-- Extras exibidos abaixo dos serviços (ex.: reposição de unha, decorações).
-- Texto livre: um item por linha, no formato "Nome: valor".
alter table public.settings
  add column if not exists extras text check (char_length(extras) <= 1000);

comment on column public.settings.extras is
  'Extras exibidos abaixo dos serviços no site. Um por linha, "Nome: valor".';


-- Sinal pelo Pix: a cliente vê o Pix depois de solicitar o horário, avisa que pagou
-- e a profissional confere no painel (caiu → registra o pagamento e confirma; não caiu → fica pendente).

-- Dados do Pix (públicos: a cliente precisa deles para pagar).
alter table public.settings
  add column if not exists pix_key      text check (char_length(pix_key) <= 77),
  add column if not exists pix_key_type text check (pix_key_type in ('cpf', 'cnpj', 'telefone', 'email', 'aleatoria')),
  add column if not exists pix_holder   text check (char_length(pix_holder) <= 60),
  add column if not exists pix_city     text check (char_length(pix_city) <= 40);

-- Sinal de cada agendamento (fotografado na criação: mudar o valor depois não altera pedidos antigos).
alter table public.appointments
  add column if not exists deposit_due     numeric(10, 2) not null default 0 check (deposit_due >= 0),
  add column if not exists pix_reported_at timestamptz,
  add column if not exists pix_check       text check (pix_check in ('received', 'not_found')),
  add column if not exists pix_checked_at  timestamptz;

create or replace function private.appointments_set_deposit()
returns trigger language plpgsql set search_path = '' as $$
declare v numeric(10, 2);
begin
  if new.source = 'online' then
    select deposit_amount into v from public.settings where id;
    new.deposit_due := least(coalesce(v, 0), new.total_price);
  else
    new.deposit_due := 0;
  end if;
  new.pix_reported_at := null; new.pix_check := null; new.pix_checked_at := null;
  return new;
end $$;
drop trigger if exists appointments_set_deposit on public.appointments;
create trigger appointments_set_deposit before insert on public.appointments
  for each row execute function private.appointments_set_deposit();

-- Consulta pública do agendamento: inclui a situação do sinal.
create or replace function public.get_booking(p_token uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  a public.appointments%rowtype;
  s public.settings%rowtype;
  v_active boolean;
begin
  select * into a from public.appointments where public_token = p_token;
  if not found then return null; end if;
  select * into s from public.settings where id;
  v_active := a.status in ('pending', 'confirmed') and a.starts_at > now();
  return jsonb_build_object(
    'code', a.code,
    'name', split_part(a.booked_name, ' ', 1),
    'service_name', a.service_name,
    'service_id', a.service_id,
    'starts_at', a.starts_at,
    'ends_at', a.ends_at,
    'duration_minutes', a.duration_minutes,
    'total_price', a.total_price,
    'status', a.status,
    'can_cancel', v_active and s.allow_client_cancel
                  and a.starts_at - now() >= make_interval(hours => s.cancel_min_hours),
    'can_reschedule', v_active and s.allow_client_reschedule
                  and a.starts_at - now() >= make_interval(hours => s.reschedule_min_hours),
    'cancel_min_hours', s.cancel_min_hours,
    'reschedule_min_hours', s.reschedule_min_hours,
    'deposit_due', a.deposit_due,
    'deposit_paid', a.pix_check = 'received' or (a.deposit_due > 0 and a.amount_paid >= a.deposit_due),
    'pix_reported_at', a.pix_reported_at,
    'pix_check', a.pix_check
  );
end $$;

-- Cliente avisa "Já fiz o Pix". Devolve os dados para o servidor montar o e-mail (nunca vão para o navegador).
create or replace function public.report_pix(p_token uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare a public.appointments%rowtype;
begin
  select * into a from public.appointments where public_token = p_token for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if a.status not in ('pending', 'confirmed') or a.starts_at <= now()
     or a.deposit_due <= 0 or a.pix_check = 'received' then
    raise exception 'PIX_NOT_EXPECTED' using errcode = 'P0001';
  end if;
  -- Já avisou e ainda não foi conferido: não repete o e-mail.
  if a.pix_reported_at is not null and a.pix_check is null then
    return jsonb_build_object('id', a.id, 'new', false);
  end if;
  update public.appointments
     set pix_reported_at = now(), pix_check = null, pix_checked_at = null
   where id = a.id;
  return jsonb_build_object('id', a.id, 'new', true, 'code', a.code, 'name', a.booked_name,
    'phone', (select c.phone from public.clients c where c.id = a.client_id),
    'service_name', a.service_name, 'starts_at', a.starts_at, 'amount', a.deposit_due,
    'again', a.pix_check = 'not_found');
end $$;

-- Profissional confere o Pix do sinal.
--   recebido: registra o pagamento (Pix) e confirma o horário;
--   não localizado: o horário continua pendente.
create or replace function public.admin_pix_check(p_id uuid, p_received boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  a public.appointments%rowtype;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  perform private.require_owner();
  select * into a from public.appointments where id = p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if a.deposit_due <= 0 or a.pix_check = 'received' or a.status not in ('pending', 'confirmed') then
    raise exception 'PIX_NOT_EXPECTED' using errcode = 'P0001';
  end if;

  if p_received then
    perform public.admin_register_payment(p_id, a.deposit_due, v_today, 'pix', 'Sinal via Pix', false, null);
    update public.appointments set pix_check = 'received', pix_checked_at = now() where id = p_id;
    if a.status = 'pending' then
      perform public.admin_set_status(p_id, 'confirmed', null);
    end if;
  else
    update public.appointments set pix_check = 'not_found', pix_checked_at = now() where id = p_id;
  end if;
  perform private.log_action(case when p_received then 'pix_received' else 'pix_not_found' end,
    'appointments', p_id::text, jsonb_build_object('amount', a.deposit_due));
end $$;

revoke execute on function public.report_pix(uuid), public.admin_pix_check(uuid, boolean) from public, anon, authenticated;
grant execute on function public.get_booking(uuid), public.report_pix(uuid) to service_role;
grant execute on function public.admin_pix_check(uuid, boolean) to authenticated;


-- =============================================================================
-- OPCIONAL — ponto de partida com base no perfil @patriciaabiancaa_nails.
-- NÃO é aplicado automaticamente. Revise antes de rodar no SQL Editor.
--
-- * Os serviços vêm dos destaques e da bio do Instagram.
-- * PREÇOS e DURAÇÕES não aparecem no perfil: estão como R$ 0,00 e 120 min só
--   para o banco aceitar. Ajuste cada um no painel (Serviços) antes de ativar.
-- * Todos entram DESATIVADOS (is_active = false): nada aparece no site até você
--   revisar e marcar "Disponível para agendamento".
-- =============================================================================

insert into public.services (name, description, price, duration_minutes, is_active, display_order) values
  ('Alongamento no molde F1',
   'Técnica com molde pré-formatado para construir as unhas, com acabamento uniforme e bem definido.',
   0.00, 120, false, 1),
  ('Soft gel',
   'Alongamento com tips de gel macio, leve e natural. Formato e decoração à sua escolha.',
   0.00, 120, false, 2),
  ('Banho em gel',
   'Camada de gel sobre a unha natural para mais resistência e brilho. Formato e decoração à sua escolha.',
   0.00, 120, false, 3),
  ('Esmaltação em gel',
   'Esmaltação com acabamento brilhante e longa duração.',
   0.00, 120, false, 4),
  ('Esmaltação tradicional',
   'Manicure com esmaltação tradicional.',
   0.00, 120, false, 5),
  ('Pedicure',
   'Cuidado completo dos pés com esmaltação.',
   0.00, 120, false, 6);

-- Dados públicos do perfil. Edite pelo painel quando quiser.
update public.settings set
  tagline         = 'Eleve sua autoestima',
  whatsapp_number = '5511997295968',
  instagram_url   = 'https://www.instagram.com/patriciaabiancaa_nails/',
  address_line    = 'Cajamar · SP'
where id;

-- As regras do salão (destaque "IMPORTANTE" no Instagram) e o valor do sinal
-- ficam para a Patrícia preencher em Configurações.
