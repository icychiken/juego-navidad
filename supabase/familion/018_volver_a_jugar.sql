-- Familion: «Volver a jugar» al acabar la partida.
--   * La revancha es una sala nueva con el mismo modo, nivel y jugadores; la partida anterior se queda como está.
--   * game.next_room dice a qué sala se pasa: la tele, el panel y los móviles lo ven y van solos.
--   * La sala nueva conserva el secreto de la clave del anfitrión: quien tenía «ABCD:secreto» entra con
--     «WXYZ:secreto», así que la clave no viaja por ningún sitio.
--   * Cada jugador se copia con joined = false y pasa a estar dentro cuando llega su móvil (my_rematch): a quien
--     se ha ido no se le espera. pair_secrets.from_pair dice qué jugador era en la sala anterior.
-- Solo añade columnas vacías y funciones: las salas y páginas abiertas siguen igual. Se puede ejecutar más de una vez.
begin;

alter table public.game add column if not exists next_room text;
alter table public.pair_secrets add column if not exists from_pair uuid;
create or replace view scoped.game as select * from public.game where room = private._room();
create or replace view scoped.pair_secrets as select * from public.pair_secrets where room = private._room();

-- La pide la tele (o el panel del presentador). Si ya hay revancha, devuelve la misma: dos toques no hacen dos salas.
-- p_seen: preguntas que esta pantalla ya ha enseñado (ver create_room); si no manda ninguna, las de esta partida.
create or replace function public.host_rematch(p text, p_seen text[] default null) returns jsonb
language plpgsql volatile security definer set search_path = public, private as $$
declare old text; fresh text; g public.game; lv text; seen text[] := p_seen; boss uuid;
begin
  perform _host(p);
  old := _room();
  select * into g from public.game where room = old for update;
  if g.round <> 8 then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  if g.next_room is null or not exists (select 1 from public.rooms where code = g.next_room) then
    select max(meta->>'level') into lv from public.items where room = old and round = 3;
    if coalesce(cardinality(seen), 0) = 0 then
      select array_agg(meta->>'ref') into seen from public.items where room = old and meta ? 'ref';
    end if;
    fresh := public.create_room(coalesce(lv, g.mode), g.mode, g.difficulty, seen)->>'code';
    update public.rooms set hash = (select hash from public.rooms where code = old) where code = fresh;
    -- Quien lleva el mando entra ya, para que no lo coja el primer móvil que llegue.
    with copied as (
      insert into public.pairs(room, slot, members, team_name, emoji, is_bot, joined)
      select fresh, slot, members, team_name, emoji, is_bot, is_bot or (not g.presenter and id is not distinct from g.controller)
      from public.pairs where room = old and joined
      returning id, slot
    ) select id into boss from copied where slot = (select slot from public.pairs where id = g.controller);
    update public.pair_secrets s set from_pair = o.id
      from public.pairs n join public.pairs o on o.room = old and o.joined and o.slot = n.slot
      where n.room = fresh and s.pair_id = n.id;
    update public.game set presenter = g.presenter, controller = case when g.presenter then null else boss end where room = fresh;
    update public.game set next_room = fresh, updated_at = greatest(now(), updated_at) where room = old returning * into g;
  end if;
  return jsonb_build_object('ok', true, 'game', to_jsonb(g));
end $$;

-- El móvil pregunta quién es en la sala nueva. token null: no estaba en la copia (entró después), se apunta allí.
create or replace function public.my_rematch(p_token uuid) returns jsonb
language plpgsql volatile security definer set search_path = public, private as $$
declare pid uuid := _pair(p_token); r text; s public.pair_secrets;
begin
  select next_room into r from public.game where room = _room();
  if r is null or not exists (select 1 from public.rooms where code = r) then return null; end if;
  select * into s from public.pair_secrets where room = r and from_pair = pid;
  if s.pair_id is not null then
    update public.pairs set joined = true where id = s.pair_id and not joined;
    update public.pair_secrets set seen_at = now() where pair_id = s.pair_id;
  end if;
  return jsonb_build_object('room', r, 'token', s.token);
end $$;

-- Una sala que se reinicia y se vuelve a jugar no debe llevar a nadie a la revancha de antes.
create or replace function private._forget_rematch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.next_room := null;
  return new;
end $$;
create or replace trigger game_forget_rematch before update on public.game
  for each row when (old.round = 8 and new.round = 0) execute function private._forget_rematch();

-- El mando puede pedir la revancha: orden «again», solo al final. El resto es igual que en 015.
create or replace function public.remote_command(p_token uuid, p_action text, p_expect jsonb, p_to uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = scoped, public, private as $$
declare pid uuid := _pair(p_token); g game; k text; secs numeric; ok boolean := true;
begin
  select * into g from game where id = 1 for update;
  if g.presenter or g.controller is distinct from pid then return jsonb_build_object('ok', false, 'reason', 'notyours'); end if;
  if p_action = 'give' then
    if p_to is null or p_to = pid or not exists (select 1 from pairs where id = p_to and joined) then
      return jsonb_build_object('ok', false, 'reason', 'invalid');
    end if;
    update game set controller = p_to, updated_at = greatest(now(), updated_at) where id = 1 returning * into g;
    return jsonb_build_object('ok', true, 'game', to_jsonb(g));
  end if;
  if p_expect is null or (p_expect->>'round')::int is distinct from g.round or p_expect->>'phase' is distinct from g.phase
     or (p_expect->>'item')::int is distinct from g.item or (p_expect->>'step')::int is distinct from g.step then
    return jsonb_build_object('ok', false, 'reason', 'stale');
  end if;
  k := concat_ws(':', g.round, g.phase, g.item, g.step);
  if p_action in ('next', 'skip') or (p_action = 'again' and g.round = 8) then
    update game set command = jsonb_build_object('id', gen_random_uuid(), 'action', p_action,
        'expect', jsonb_build_object('round', g.round, 'phase', g.phase, 'item', g.item, 'step', g.step)),
      updated_at = greatest(now(), updated_at) where id = 1 returning * into g;
  elsif p_action = 'pause' then
    secs := extract(epoch from g.timer_ends_at - now());
    if g.phase <> 'play' or secs is null or secs <= 0 then return jsonb_build_object('ok', false, 'reason', 'noclock'); end if;
    update game set timer_ends_at = null, paused = jsonb_build_object('left', round(secs, 2), 'at', now(), 'key', k),
      updated_at = greatest(now(), updated_at) where id = 1 returning * into g;
  elsif p_action = 'resume' then
    if g.paused->>'key' is distinct from k then return jsonb_build_object('ok', false, 'reason', 'noclock'); end if;
    update game set timer_ends_at = now() + make_interval(secs => (g.paused->>'left')::double precision),
      -- La rapidez solo puntúa en la ronda 1. En las demás la hora de inicio identifica el dibujo: no se toca.
      item_started_at = case when g.round = 1 then item_started_at + (now() - (g.paused->>'at')::timestamptz) else item_started_at end,
      paused = null, updated_at = greatest(now(), updated_at) where id = 1 returning * into g;
  elsif p_action = 'more' then
    if g.timer_ends_at is null or g.timer_ends_at <= now() then return jsonb_build_object('ok', false, 'reason', 'noclock'); end if;
    update game set timer_ends_at = timer_ends_at + interval '15 seconds', updated_at = greatest(now(), updated_at) where id = 1 returning * into g;
  else
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  return jsonb_build_object('ok', true, 'game', to_jsonb(g));
end $$;

revoke all on function private._forget_rematch() from public;
grant execute on function public.host_rematch(text, text[]), public.my_rematch(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
