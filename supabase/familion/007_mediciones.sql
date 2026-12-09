-- Familion: mediciones de fluidez. Cada pantalla (tele, panel, móviles) apunta cuánto tarda en
-- enterarse de cada cambio y cuánto tarda la carrera en cargar. Solo se escribe con log_metrics.

-- Los contadores de respuestas llevan la hora del último cambio, para medir cuánto tarda en verse.
alter table public.answer_counts add column if not exists updated_at timestamptz not null default now();
create or replace view scoped.answer_counts as select * from public.answer_counts where room = private._room();

create or replace function private._on_answer_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.answer_counts(room, round, idx, kind, n)
  values (new.room, new.round, new.idx, case when tg_op = 'INSERT' then 'a' else 'u' end, 1)
  on conflict (room, round, idx, kind) do update set n = answer_counts.n + 1, updated_at = now();
  return new;
end $$;

create or replace function private._on_vote_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.answer_counts(room, round, idx, kind, n) values (new.room, new.round, new.idx, 'v', 1)
  on conflict (room, round, idx, kind) do update set n = answer_counts.n + 1, updated_at = now();
  return new;
end $$;

create table if not exists public.metrics (
  id bigserial primary key,
  room text not null references public.rooms on delete cascade,
  at timestamptz not null default now(),
  screen text not null,
  kind text not null,
  ms int,
  round int,
  phase text,
  meta jsonb not null default '{}'
);
create index if not exists metrics_room_at on public.metrics(room, at);
alter table public.metrics enable row level security; -- sin políticas: nadie la lee ni escribe directamente

create or replace function public.log_metrics(p_rows jsonb) returns void
language plpgsql security definer set search_path = public, private as $$
declare r text := private._room();
begin
  if r is null or r = '' or r = 'BANK' or not exists (select 1 from rooms where code = r) then return; end if;
  insert into metrics(room, screen, kind, ms, round, phase, meta)
  select r, left(coalesce(x->>'screen', ''), 10), left(coalesce(x->>'kind', ''), 30),
         least(greatest(round((x->>'ms')::numeric), -600000), 600000)::int,
         (x->>'round')::int, left(x->>'phase', 10), coalesce(x->'meta', '{}')
  from (select x from jsonb_array_elements(p_rows) x limit 60) s;
end $$;
grant execute on function public.log_metrics(jsonb) to anon;
