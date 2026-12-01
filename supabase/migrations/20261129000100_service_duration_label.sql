-- Duração exibida para a cliente (ex.: "2h30 a 3h").
-- Apenas texto de exibição: a agenda continua reservando duration_minutes
-- (cadastre ali o tempo MÁXIMO do procedimento para não encavalar horários).
alter table public.services
  add column if not exists duration_label text
  check (duration_label is null or char_length(btrim(duration_label)) between 1 and 40);

comment on column public.services.duration_label is
  'Texto opcional exibido no site no lugar da duração (ex.: "2h30 a 3h"). Não altera a reserva na agenda.';
