-- Familion: el mismo juego, con salas. Cada partida es una sala con un código de 4 letras.
--
-- Cómo se aísla cada sala sin reescribir las funciones del juego:
--   * Las tablas reales (esquema public) llevan una columna `room`.
--   * El esquema `scoped` tiene una vista por tabla que solo enseña la sala actual
--     (room = private._room()). Las funciones del juego tienen `scoped` primero en su
--     search_path, así que su SQL de siempre ("from game where id = 1") ve solo su sala.
--   * La sala actual sale de: la pareja del token (teléfonos), la clave del anfitrión
--     ("ABCD:secreto", panel y tele) o, para lecturas públicas, la cabecera x-room.
--   * Los clientes leen las tablas reales filtrando por room y se suscriben con filtro room=eq.ABCD.

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;
create schema if not exists scoped;
revoke all on schema scoped from public, anon, authenticated;
revoke all on schema private from public, anon, authenticated;

-- ---------- Sala actual ----------
create or replace function private._room() returns text
language sql stable as $$
  select coalesce(nullif(current_setting('app.room', true), ''),
                  upper(nullif(current_setting('request.headers', true), '')::json->>'x-room'));
$$;

create or replace function private._enter(r text) returns void
language plpgsql volatile as $$
begin
  perform set_config('app.room', coalesce(r, ''), true);
end $$;

-- ---------- Tablas ----------
create table public.rooms (
  code text primary key,
  hash text not null,
  created_at timestamptz not null default now(),
  last_active timestamptz not null default now()
);

create table public.game (
  room text not null default private._room() references public.rooms on delete cascade,
  id int not null default 1 check (id = 1),
  round int not null default 0,
  phase text not null default 'intro' check (phase in ('intro','play','reveal','scores')),
  item int not null default 0,
  step int not null default 0,
  item_started_at timestamptz,
  timer_ends_at timestamptz,
  scoreboard_hidden boolean not null default false,
  drawer_pair uuid,
  skipped int[] not null default '{}',
  lobby_stage text not null default 'qr',
  updated_at timestamptz not null default now(),
  survey_open boolean not null default true,
  survey_epoch int not null default 1,
  race jsonb,
  primary key (room, id)
);

create table public.pairs (
  id uuid primary key default gen_random_uuid(),
  room text not null default private._room() references public.rooms on delete cascade,
  slot int not null,
  members text not null default '',
  team_name text,
  emoji text,
  joined boolean not null default false,
  turron_round int,
  is_bot boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.pairs(room);

create table public.pair_secrets (
  pair_id uuid primary key references public.pairs on delete cascade,
  room text not null default private._room(),
  token uuid not null default gen_random_uuid() unique,
  join_code text not null
);

create table public.items (
  room text not null default private._room() references public.rooms on delete cascade,
  round int not null,
  idx int not null,
  kind text not null,
  prompt jsonb not null default '{}',
  options jsonb,
  solution jsonb,
  meta jsonb not null default '{}',
  primary key (room, round, idx)
);

create table public.answers (
  id bigserial primary key,
  room text not null default private._room() references public.rooms on delete cascade,
  pair_id uuid not null references public.pairs on delete cascade,
  round int not null,
  idx int not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (pair_id, round, idx)
);
create index on public.answers(room, round, idx);

create table public.votes (
  room text not null default private._room() references public.rooms on delete cascade,
  voter uuid not null references public.pairs on delete cascade,
  round int not null,
  idx int not null,
  answer_id bigint not null references public.answers on delete cascade,
  created_at timestamptz not null default now(),
  primary key (voter, round, idx)
);

create table public.score_events (
  id bigserial primary key,
  room text not null default private._room() references public.rooms on delete cascade,
  pair_id uuid not null references public.pairs on delete cascade,
  round int not null,
  points int not null,
  tag text not null,
  reason text,
  created_at timestamptz not null default now()
);
create index on public.score_events(room);

create table public.answer_counts (
  room text not null default private._room() references public.rooms on delete cascade,
  round int not null,
  idx int not null,
  kind text not null default 'a',
  n int not null default 0,
  primary key (room, round, idx, kind)
);

create table public.survey_responses (
  room text not null default private._room() references public.rooms on delete cascade,
  respondent uuid not null,
  idx int not null,
  name text,
  answer text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  epoch int not null default 1,
  primary key (room, respondent, idx)
);

create table public.feedback (
  respondent uuid primary key,
  liked text default '',
  change text default '',
  would_pay text,
  price text,
  email text,
  notify boolean default false,
  source text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Seguridad: lectura pública de lo que ve la tele; el resto solo por funciones ----------
alter table public.rooms enable row level security;
alter table public.game enable row level security;
alter table public.pairs enable row level security;
alter table public.pair_secrets enable row level security;
alter table public.items enable row level security;
alter table public.answers enable row level security;
alter table public.votes enable row level security;
alter table public.score_events enable row level security;
alter table public.answer_counts enable row level security;
alter table public.survey_responses enable row level security;
alter table public.feedback enable row level security;
create policy "lectura publica" on public.game for select using (true);
create policy "lectura publica" on public.pairs for select using (true);
create policy "lectura publica" on public.score_events for select using (true);
create policy "lectura publica" on public.answer_counts for select using (true);
alter publication supabase_realtime add table public.game, public.pairs, public.score_events, public.answer_counts;

-- ---------- Vistas de la sala actual (lo que ven las funciones) ----------
create view scoped.game as select * from public.game where room = private._room();
create view scoped.pairs as select * from public.pairs where room = private._room();
create view scoped.pair_secrets as select * from public.pair_secrets where room = private._room();
create view scoped.items as select * from public.items where room = private._room();
create view scoped.answers as select * from public.answers where room = private._room();
create view scoped.votes as select * from public.votes where room = private._room();
create view scoped.score_events as select * from public.score_events where room = private._room();
create view scoped.answer_counts as select * from public.answer_counts where room = private._room();
create view scoped.survey_responses as select * from public.survey_responses where room = private._room();
create view scoped.host_secret as select 1 as id, hash from public.rooms where code = private._room();
