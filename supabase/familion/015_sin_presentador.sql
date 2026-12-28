-- Familion: jugar sin presentador. Un jugador lleva «el mando» desde su móvil y juega como los demás.
--   * game.presenter: true (como siempre, con panel) | false (sin presentador).
--   * La tele, que tiene la clave de la sala, lleva la partida (puntúa, revela, arranca el tiempo).
--     El móvil con el mando solo deja una orden en game.command y la tele la cumple: así ese móvil
--     nunca tiene la clave ni ve respuestas antes de tiempo.
--   * game.paused: reloj parado, {left: segundos que quedaban, at, key: pregunta a la que pertenece}.
--   * pairs.ready_key: a qué ha dicho «Listo» cada jugador: '4' (ronda 4) o '4:2' (su turno, ronda 4, dibujo 3).
--   * pair_secrets.seen_at: última señal de cada móvil. Si quien lleva el mando desaparece, pasa a otro.
-- Solo añade columnas con valor por defecto y funciones nuevas: las salas y páginas de antes siguen igual.
-- Se puede ejecutar más de una vez.
begin;

alter table public.game add column if not exists presenter boolean not null default true;
alter table public.game add column if not exists controller uuid;
alter table public.game add column if not exists command jsonb;
alter table public.game add column if not exists paused jsonb;
alter table public.pairs add column if not exists ready_key text;
alter table public.pair_secrets add column if not exists seen_at timestamptz not null default now();
create or replace view scoped.game as select * from public.game where room = private._room();
create or replace view scoped.pairs as select * from public.pairs where room = private._room();
create or replace view scoped.pair_secrets as select * from public.pair_secrets where room = private._room();

-- Recién creada la sala, la tele elige si hay presentador.
create or replace function public.host_set_presenter(p text, p_on boolean) returns jsonb
language plpgsql volatile security definer set search_path = scoped, public, private as $$
declare g game;
begin
  perform _host(p);
  update game set presenter = p_on, controller = null, command = null, paused = null, updated_at = greatest(now(), updated_at)
  where id = 1 and round = 0 returning * into g;
  if g.id is null then raise exception 'la partida ya ha empezado' using errcode = 'P0001'; end if;
  return to_jsonb(g);
end $$;

-- Señal de vida del móvil (cada pocos segundos mientras está a la vista).
create or replace function public.player_beat(p_token uuid) returns void
language plpgsql volatile security definer set search_path = scoped, public, private as $$
declare pid uuid := _pair(p_token);
begin
  update pair_secrets set seen_at = now() where pair_id = pid;
end $$;

-- «Listo»: vale para la ronda que se está presentando o para el turno de quien tararea o dibuja.
create or replace function public.set_ready(p_token uuid) returns jsonb
language plpgsql volatile security definer set search_path = scoped, public, private as $$
declare pid uuid := _pair(p_token); g game; k text;
begin
  select * into g from game where id = 1;
  if g.presenter then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  if g.phase = 'intro' and g.round between 1 and 7 then k := g.round::text;
  elsif g.phase = 'play' and g.round in (2, 4) and g.drawer_pair = pid then k := g.round || ':' || g.item;
  else return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  update pairs set ready_key = k where id = pid and ready_key is distinct from k;
  return jsonb_build_object('ok', true);
end $$;

-- Órdenes del mando. «next» y «skip» las cumple la tele; el reloj y ceder el mando se hacen aquí.
-- p_expect es la pantalla que veía el móvil: si la partida ya ha avanzado, la orden no vale.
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
  if p_action in ('next', 'skip') then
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

-- Códigos para entrar desde otro móvil: los ve quien lleva el mando (con presentador, están en su panel).
create or replace function public.remote_codes(p_token uuid) returns jsonb
language plpgsql volatile security definer set search_path = scoped, public, private as $$
declare pid uuid := _pair(p_token); g game;
begin
  select * into g from game where id = 1;
  if g.presenter or g.controller is distinct from pid then return '[]'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'code', s.join_code) order by p.slot)
    from pairs p join pair_secrets s on s.pair_id = p.id where p.id <> pid), '[]');
end $$;

-- La tele pregunta cada pocos segundos: quién no da señales, y si hay que pasar el mando.
-- Lo recibe primero quien entró antes en la sala. Si no hay nadie más a la vista, no se mueve.
create or replace function public.host_watch_players(p text) returns jsonb
language plpgsql volatile security definer set search_path = scoped, public, private as $$
declare g game; heir uuid; away jsonb; limit_at timestamptz := now() - interval '35 seconds';
begin
  perform _host(p);
  select * into g from game where id = 1 for update;
  if g.presenter then return jsonb_build_object('away', '[]'::jsonb, 'game', to_jsonb(g)); end if;
  if g.controller is null or not exists (
      select 1 from pairs x join pair_secrets s on s.pair_id = x.id where x.id = g.controller and x.joined and s.seen_at > limit_at) then
    select x.id into heir from pairs x join pair_secrets s on s.pair_id = x.id
      where x.joined and s.seen_at > limit_at order by x.created_at, x.slot limit 1;
    if heir is not null and heir is distinct from g.controller then
      update game set controller = heir, updated_at = greatest(now(), updated_at) where id = 1 returning * into g;
    end if;
  end if;
  select coalesce(jsonb_agg(x.id), '[]') into away from pairs x join pair_secrets s on s.pair_id = x.id
    where x.joined and s.seen_at <= limit_at;
  return jsonb_build_object('away', away, 'game', to_jsonb(g));
end $$;

grant execute on function public.host_set_presenter(text, boolean), public.player_beat(uuid), public.set_ready(uuid),
  public.remote_command(uuid, text, jsonb, uuid), public.remote_codes(uuid), public.host_watch_players(text) to anon, authenticated;

commit;
