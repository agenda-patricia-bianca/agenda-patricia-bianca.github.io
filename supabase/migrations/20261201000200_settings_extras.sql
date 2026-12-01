-- Extras exibidos abaixo dos serviços (ex.: reposição de unha, decorações).
-- Texto livre: um item por linha, no formato "Nome: valor".
alter table public.settings
  add column if not exists extras text check (char_length(extras) <= 1000);

comment on column public.settings.extras is
  'Extras exibidos abaixo dos serviços no site. Um por linha, "Nome: valor".';
