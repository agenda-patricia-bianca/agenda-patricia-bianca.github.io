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
