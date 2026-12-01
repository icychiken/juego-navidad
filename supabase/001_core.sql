-- Juego de Navidad: esquema y funciones (referencia; aplicado en Supabase como 001_tables, 002, 003, 005 y 004_host_borrados).
-- Los teléfonos y el panel solo hablan con la base de datos a través de funciones
-- security definer: los teléfonos con el token de su pareja, el panel con la clave.

create extension if not exists pgcrypto with schema extensions;

-- ---------- Tablas ----------
create table public.game (
  id int primary key default 1 check (id = 1),
  round int not null default 0,            -- 0 bienvenida, 1..7 rondas, 8 podio
  phase text not null default 'intro' check (phase in ('intro','play','reveal','scores')),
  item int not null default 0,
  step int not null default 0,
  item_started_at timestamptz,
  timer_ends_at timestamptz,
  scoreboard_hidden boolean not null default false,
  drawer_pair uuid,
  skipped int[] not null default '{}',
  lobby_stage text not null default 'qr',   -- qr | draw (sorteo) | ready
  updated_at timestamptz not null default now()
);
insert into public.game default values;

create table public.pairs (
  id uuid primary key default gen_random_uuid(),
  slot int not null,
  members text not null,
  team_name text,
  emoji text,
  joined boolean not null default false,
  turron_round int,
  is_bot boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.pair_secrets (
  pair_id uuid primary key references public.pairs on delete cascade,
  token uuid not null default gen_random_uuid() unique,
  join_code text not null
);

create table public.items (
  round int not null,
  idx int not null,
  kind text not null,
  prompt jsonb not null default '{}',
  options jsonb,
  solution jsonb,
  meta jsonb not null default '{}',
  primary key (round, idx)
);

create table public.answers (
  id bigserial primary key,
  pair_id uuid not null references public.pairs on delete cascade,
  round int not null,
  idx int not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (pair_id, round, idx)
);

create table public.votes (
  voter uuid not null references public.pairs on delete cascade,
  round int not null,
  idx int not null,
  answer_id bigint not null references public.answers on delete cascade,
  created_at timestamptz not null default now(),
  primary key (voter, round, idx)
);

create table public.score_events (
  id bigserial primary key,
  pair_id uuid not null references public.pairs on delete cascade,
  round int not null,
  points int not null,
  tag text not null,
  reason text,
  created_at timestamptz not null default now()
);

create table public.answer_counts (
  round int not null,
  idx int not null,
  kind text not null default 'a',   -- a: respuestas, v: votos
  n int not null default 0,
  primary key (round, idx, kind)
);

create table public.host_secret (
  id int primary key default 1 check (id = 1),
  hash text not null
);

-- ---------- Seguridad ----------
alter table public.game enable row level security;
alter table public.pairs enable row level security;
alter table public.pair_secrets enable row level security;
alter table public.items enable row level security;
alter table public.answers enable row level security;
alter table public.votes enable row level security;
alter table public.score_events enable row level security;
alter table public.answer_counts enable row level security;
alter table public.host_secret enable row level security;

create policy "lectura publica" on public.game for select using (true);
create policy "lectura publica" on public.pairs for select using (true);
create policy "lectura publica" on public.score_events for select using (true);
create policy "lectura publica" on public.answer_counts for select using (true);

alter publication supabase_realtime add table public.game, public.pairs, public.score_events, public.answer_counts;

-- ---------- Ayudantes internos (esquema private, no expuesto por la API) ----------
create schema if not exists private;
create or replace function private._norm(t text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(
    lower(translate(coalesce(t,''),
      'áàäâãéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ·',
      'aaaaaeeeeiiiiooooouuuuncAAAAAEEEEIIIIOOOOOUUUUNC.')),
    '[^a-z0-9]', '', 'g');
$$;

create or replace function private._code() returns text
language sql volatile set search_path = public as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random()*24)::int, 1), '')
  from generate_series(1,4);
$$;

create or replace function private._pair(p_token uuid) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare pid uuid;
begin
  select pair_id into pid from pair_secrets where token = p_token;
  if pid is null then raise exception 'pareja desconocida' using errcode = 'P0001'; end if;
  return pid;
end $$;

create or replace function private._host(p text) returns void
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from host_secret where hash = crypt(coalesce(p,''), hash)) then
    raise exception 'clave incorrecta' using errcode = 'P0001';
  end if;
end $$;

create or replace function private._score(pid uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(points),0)::int from score_events where pair_id = pid;
$$;

create or replace function private._on_pair_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into pair_secrets(pair_id, join_code) values (new.id, _code());
  return new;
end $$;
create trigger pairs_secret after insert on public.pairs for each row execute function private._on_pair_insert();

create or replace function private._on_answer_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- 'a' cuenta respuestas nuevas; 'u' solo avisa de cambios (ediciones, marcas del presentador).
  insert into answer_counts(round, idx, kind, n)
  values (new.round, new.idx, case when tg_op = 'INSERT' then 'a' else 'u' end, 1)
  on conflict (round, idx, kind) do update set n = answer_counts.n + 1;
  return new;
end $$;
create trigger answers_count after insert or update on public.answers for each row execute function private._on_answer_change();

create or replace function private._on_vote_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into answer_counts(round, idx, kind, n) values (new.round, new.idx, 'v', 1)
  on conflict (round, idx, kind) do update set n = answer_counts.n + 1;
  return new;
end $$;
create trigger votes_count after insert on public.votes for each row execute function private._on_vote_insert();

-- ---------- Funciones de los teléfonos ----------
create or replace function public.server_now() returns timestamptz
language sql stable as $$ select now() $$;

create or replace function public.join_pair(p_pair uuid, p_code text default null) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare s pair_secrets; already boolean;
begin
  select joined into already from pairs where id = p_pair;
  if already is null then raise exception 'pareja desconocida' using errcode = 'P0001'; end if;
  select * into s from pair_secrets where pair_id = p_pair;
  if already and upper(coalesce(p_code,'')) <> s.join_code then
    raise exception 'codigo necesario' using errcode = 'P0001';
  end if;
  update pairs set joined = true where id = p_pair;
  return s.token;
end $$;

create or replace function public.set_team(p_token uuid, p_name text, p_emoji text) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  update pairs set team_name = left(trim(p_name), 28), emoji = left(p_emoji, 8)
  where id = _pair(p_token);
end $$;

create or replace function public.my_status(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare pid uuid := _pair(p_token); g game; p pairs; a jsonb; v bigint;
begin
  select * into g from game where id = 1;
  select * into p from pairs where id = pid;
  select payload into a from answers where pair_id = pid and round = g.round and idx = g.item;
  select answer_id into v from votes where voter = pid and round = g.round and idx = g.item;
  return jsonb_build_object(
    'pair', to_jsonb(p), 'score', _score(pid),
    'answer', a, 'vote', v);
end $$;

create or replace function public.use_turron(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare pid uuid := _pair(p_token); g game;
begin
  select * into g from game where id = 1;
  if g.round not between 1 and 6 or g.phase <> 'intro' then
    return jsonb_build_object('ok', false, 'reason', 'closed');
  end if;
  update pairs set turron_round = g.round where id = pid and turron_round is null;
  if not found then return jsonb_build_object('ok', false, 'reason', 'used'); end if;
  return jsonb_build_object('ok', true, 'round', g.round);
end $$;

create or replace function public.current_item() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'round', i.round, 'idx', i.idx, 'kind', i.kind,
    'prompt', case when i.kind = 'final' and g.phase = 'play' and g.step = 0 then i.prompt - 'question' else i.prompt end,
    'options', i.options,
    'meta', i.meta - 'code' - 'hint',
    'solution', case when g.phase = 'reveal' then i.solution end)
  from items i join game g on g.id = 1
  where i.round = g.round and i.idx = g.item and g.phase in ('play','reveal') and g.round <> 6;
$$;

create or replace function public.my_secret_word(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare pid uuid := _pair(p_token); g game; w jsonb;
begin
  select * into g from game where id = 1;
  if g.round <> 4 or g.drawer_pair is distinct from pid or g.phase not in ('play','reveal') then return null; end if;
  select solution -> 'word' into w from items where round = 4 and idx = g.item;
  return w;
end $$;

create or replace function public.submit_answer(p_token uuid, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare pid uuid := _pair(p_token); g game; total int; bet int; arr jsonb;
begin
  select * into g from game where id = 1;
  if g.phase <> 'play' then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  if g.timer_ends_at is not null and now() > g.timer_ends_at + interval '1.5 seconds' then
    return jsonb_build_object('ok', false, 'reason', 'late');
  end if;

  if g.round = 1 then
    insert into answers(pair_id, round, idx, payload)
    values (pid, 1, g.item, jsonb_build_object('choice', (p_payload->>'choice')::int))
    on conflict (pair_id, round, idx) do nothing;
    if not found then return jsonb_build_object('ok', false, 'reason', 'already'); end if;

  elsif g.round = 3 then
    select coalesce(jsonb_agg(left(trim(x), 60)), '[]') into arr
    from (select x from jsonb_array_elements_text(coalesce(p_payload->'answers','[]')) as x
          where trim(x) <> '' limit 3) s;
    insert into answers(pair_id, round, idx, payload) values (pid, 3, g.item, jsonb_build_object('answers', arr))
    on conflict (pair_id, round, idx) do update set payload = excluded.payload, updated_at = now();

  elsif g.round = 4 then
    if pid = g.drawer_pair then return jsonb_build_object('ok', false, 'reason', 'drawer'); end if;
    insert into answers(pair_id, round, idx, payload)
    values (pid, 4, g.item, jsonb_build_object('guesses',
      jsonb_build_array(jsonb_build_object('text', left(trim(p_payload->>'text'), 40), 'at', now()))))
    on conflict (pair_id, round, idx) do update
      set payload = jsonb_set(answers.payload, '{guesses}',
            coalesce(answers.payload->'guesses','[]') || (excluded.payload->'guesses')),
          updated_at = now();

  elsif g.round = 5 then
    if g.step <> 0 then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
    insert into answers(pair_id, round, idx, payload)
    values (pid, 5, g.item, jsonb_build_object('text', left(trim(p_payload->>'text'), 90)))
    on conflict (pair_id, round, idx) do update set payload = excluded.payload, updated_at = now();

  elsif g.round = 7 then
    if g.step = 0 then
      total := _score(pid);
      bet := greatest(0, least(coalesce((p_payload->>'bet')::int, 0), floor(greatest(total,0) / 2.0)::int));
      insert into answers(pair_id, round, idx, payload) values (pid, 7, g.item, jsonb_build_object('bet', bet))
      on conflict (pair_id, round, idx) do update
        set payload = answers.payload || jsonb_build_object('bet', bet), updated_at = now();
    elsif g.step = 1 then
      insert into answers(pair_id, round, idx, payload)
      values (pid, 7, g.item, jsonb_build_object('bet', 0, 'text', left(trim(p_payload->>'text'), 60)))
      on conflict (pair_id, round, idx) do update
        set payload = answers.payload || jsonb_build_object('text', left(trim(p_payload->>'text'), 60)), updated_at = now();
    else
      return jsonb_build_object('ok', false, 'reason', 'closed');
    end if;
  else
    return jsonb_build_object('ok', false, 'reason', 'closed');
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.vote_options(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare pid uuid := _pair(p_token); g game;
begin
  select * into g from game where id = 1;
  if g.round <> 5 or g.step <> 1 or g.phase <> 'play' then return '[]'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'text', a.payload->>'text') order by md5(a.id::text))
    from answers a where a.round = 5 and a.idx = g.item and a.pair_id <> pid and coalesce(a.payload->>'text','') <> ''), '[]');
end $$;

create or replace function public.cast_vote(p_token uuid, p_answer bigint) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare pid uuid := _pair(p_token); g game;
begin
  select * into g from game where id = 1;
  if g.round <> 5 or g.step <> 1 or g.phase <> 'play' then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  if not exists (select 1 from answers where id = p_answer and round = 5 and idx = g.item and pair_id <> pid) then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  insert into votes(voter, round, idx, answer_id) values (pid, 5, g.item, p_answer)
  on conflict (voter, round, idx) do update set answer_id = excluded.answer_id;
  return jsonb_build_object('ok', true);
end $$;

-- Ronda 6: búsqueda con QR. Cada pareja recorre los QR en un orden rotado por su posición.
create or replace function public.my_qr_next(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare pid uuid := _pair(p_token); s int; total int; solved int; nxt items;
begin
  select slot into s from pairs where id = pid;
  select count(*) into total from items where round = 6;
  select count(*) into solved from answers where pair_id = pid and round = 6;
  select i.* into nxt from items i
   where i.round = 6 and not exists (select 1 from answers a where a.pair_id = pid and a.round = 6 and a.idx = i.idx)
   order by (i.idx - s % greatest(total,1) + total * 10) % greatest(total,1)
   limit 1;
  return jsonb_build_object('solved', solved, 'total', total,
    'done', solved >= total and total > 0,
    'next_hint', case when nxt.idx is null then null else nxt.meta -> 'hint' end);
end $$;

create or replace function public.scan_qr(p_token uuid, p_code text) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare pid uuid := _pair(p_token); g game; i items;
begin
  select * into g from game where id = 1;
  if g.round <> 6 or g.phase <> 'play' then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  select * into i from items where round = 6 and upper(meta->>'code') = upper(trim(p_code));
  if i.idx is null then return jsonb_build_object('ok', false, 'reason', 'unknown'); end if;
  return jsonb_build_object('ok', true, 'idx', i.idx, 'prompt', i.prompt, 'options', i.options,
    'solved', exists (select 1 from answers where pair_id = pid and round = 6 and idx = i.idx));
end $$;

create or replace function public.answer_qr(p_token uuid, p_code text, p_answer text) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare pid uuid := _pair(p_token); g game; i items; ok boolean;
begin
  select * into g from game where id = 1;
  if g.round <> 6 or g.phase <> 'play' then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  select * into i from items where round = 6 and upper(meta->>'code') = upper(trim(p_code));
  if i.idx is null then return jsonb_build_object('ok', false, 'reason', 'unknown'); end if;
  select exists (select 1 from jsonb_array_elements_text(i.solution->'accept') x where _norm(x) = _norm(p_answer)) into ok;
  if ok then
    insert into answers(pair_id, round, idx, payload) values (pid, 6, i.idx, jsonb_build_object('ok', true))
    on conflict (pair_id, round, idx) do nothing;
  end if;
  return jsonb_build_object('ok', true, 'correct', ok) || my_qr_next(p_token);
end $$;

-- ---------- Funciones del panel (clave de presentador) ----------
create or replace function public.host_check(p text) returns boolean
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  return exists (select 1 from host_secret where hash = crypt(coalesce(p,''), hash));
end $$;

create or replace function public.host_change_pin(p text, p_new text) returns void
language plpgsql security definer set search_path = public, private, extensions as $$
begin
  perform _host(p);
  if length(coalesce(p_new,'')) < 4 then raise exception 'clave demasiado corta' using errcode = 'P0001'; end if;
  update host_secret set hash = crypt(p_new, gen_salt('bf')) where id = 1;
end $$;

-- patch: {expect:{round,phase,item,step}, round, phase, item, step, timer_seconds, timer_stop,
--         scoreboard_hidden, drawer_pair, skipped, lobby_stage}
create or replace function public.host_set_game(p text, patch jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g game; e jsonb := patch -> 'expect';
begin
  perform _host(p);
  select * into g from game where id = 1 for update;
  if e is not null and (
       (e ? 'round' and (e->>'round')::int <> g.round) or
       (e ? 'phase' and e->>'phase' <> g.phase) or
       (e ? 'item'  and (e->>'item')::int <> g.item) or
       (e ? 'step'  and (e->>'step')::int <> g.step)) then
    return to_jsonb(g) || jsonb_build_object('stale', true);
  end if;
  update game set
    round = coalesce((patch->>'round')::int, round),
    phase = coalesce(patch->>'phase', phase),
    item = coalesce((patch->>'item')::int, item),
    step = coalesce((patch->>'step')::int, step),
    scoreboard_hidden = coalesce((patch->>'scoreboard_hidden')::boolean, scoreboard_hidden),
    lobby_stage = coalesce(patch->>'lobby_stage', lobby_stage),
    skipped = case when patch ? 'skipped' then array(select jsonb_array_elements_text(patch->'skipped')::int) else skipped end,
    drawer_pair = case when patch ? 'drawer_pair' then nullif(patch->>'drawer_pair','')::uuid else drawer_pair end,
    item_started_at = case when patch ? 'timer_seconds' then now() else item_started_at end,
    timer_ends_at = case when patch ? 'timer_seconds' then now() + make_interval(secs => (patch->>'timer_seconds')::int)
                         when patch ? 'timer_add' and timer_ends_at is not null then timer_ends_at + make_interval(secs => (patch->>'timer_add')::int)
                         when (patch->>'timer_stop')::boolean then null else timer_ends_at end,
    updated_at = now()
  where id = 1
  returning * into g;
  return to_jsonb(g);
end $$;

create or replace function public.host_pairs(p text) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
begin
  perform _host(p);
  return coalesce((select jsonb_agg(to_jsonb(x) || jsonb_build_object('join_code', s.join_code, 'token', s.token) order by x.slot)
    from pairs x join pair_secrets s on s.pair_id = x.id), '[]');
end $$;

-- list: [{id?, members, slot, is_bot}]
create or replace function public.host_save_pairs(p text, list jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  perform _host(p);
  delete from pairs where id not in (
    select (x->>'id')::uuid from jsonb_array_elements(list) x where x ? 'id' and x->>'id' <> '');
  for r in select * from jsonb_array_elements(list) loop
    if r ? 'id' and r->>'id' <> '' then
      update pairs set members = r->>'members', slot = (r->>'slot')::int,
        is_bot = coalesce((r->>'is_bot')::boolean, false)
      where id = (r->>'id')::uuid;
    else
      insert into pairs(members, slot, is_bot)
      values (r->>'members', (r->>'slot')::int, coalesce((r->>'is_bot')::boolean, false));
    end if;
  end loop;
  return host_pairs(p);
end $$;

create or replace function public.host_items(p text, p_round int) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
begin
  perform _host(p);
  return coalesce((select jsonb_agg(to_jsonb(i) order by i.idx) from items i where i.round = p_round), '[]');
end $$;

create or replace function public.host_answers(p text, p_round int) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
begin
  perform _host(p);
  return coalesce((select jsonb_agg(to_jsonb(a) order by a.id) from answers a where a.round = p_round), '[]');
end $$;

create or replace function public.host_votes(p text, p_round int) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
begin
  perform _host(p);
  return coalesce((select jsonb_agg(to_jsonb(v)) from votes v where v.round = p_round), '[]');
end $$;

-- Sustituye todas las puntuaciones con esa etiqueta (puntuar dos veces lo mismo no duplica).
-- events: [{pair_id, round, points, reason}]
create or replace function public.host_set_scores(p text, p_tag text, events jsonb) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform _host(p);
  delete from score_events where tag = p_tag;
  insert into score_events(pair_id, round, points, tag, reason)
  select (e->>'pair_id')::uuid, (e->>'round')::int, (e->>'points')::int, p_tag, e->>'reason'
  from jsonb_array_elements(coalesce(events,'[]')) e
  where (e->>'points')::int <> 0;
end $$;

-- Marca del presentador sobre una respuesta (aciertos, catalán, casillas de la encuesta).
create or replace function public.host_patch_answer(p text, p_id bigint, p_patch jsonb) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform _host(p);
  update answers set payload = payload || jsonb_build_object('host', coalesce(payload->'host','{}') || p_patch),
    updated_at = now() where id = p_id;
end $$;

create or replace function public.host_undo_score(p text) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform _host(p);
  delete from score_events where id = (select max(id) from score_events);
end $$;

create or replace function public.host_reset(p text) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform _host(p);
  delete from votes where true;
  delete from answers where true;
  delete from score_events where true;
  delete from answer_counts where true;
  update pairs set joined = false, team_name = null, emoji = null, turron_round = null where true;
  update pair_secrets set token = gen_random_uuid(), join_code = _code() where true;
  update game set round = 0, phase = 'intro', item = 0, step = 0, item_started_at = null,
    timer_ends_at = null, scoreboard_hidden = false, drawer_pair = null, lobby_stage = 'qr',
    updated_at = now() where id = 1;
end $$;

