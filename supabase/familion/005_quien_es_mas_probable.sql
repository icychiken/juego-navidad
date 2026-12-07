-- Familion, ronda 3: «¿Quién es más probable que…?». Las opciones son las personas de la mesa,
-- sacadas de los nombres de cada equipo («Ana y Marc», «Pau, Laia»). Filtro familia / +18 al crear la sala.

create or replace function private._people() returns jsonb
language sql stable security definer set search_path = scoped, public, private as $$
  select coalesce(jsonb_agg(jsonb_build_object('es', n) order by slot, ord), '[]'::jsonb)
  from (
    select distinct on (lower(n)) n, slot, ord
    from (
      select trim(t.n) n, p.slot, t.ord
      from pairs p,
           regexp_split_to_table(p.members, '\s*(,|/|&|\+|\s+y\s+|\s+e\s+|\s+i\s+)\s*', 'i') with ordinality as t(n, ord)
      where p.joined
    ) x
    where n <> ''
    order by lower(n), slot, ord
  ) y;
$$;

create or replace function private._options(p_meta jsonb, p_options jsonb) returns jsonb
language sql stable security definer set search_path = scoped, public, private as $$
  select case when p_meta->>'vote' = 'people' then private._people() else p_options end;
$$;

create or replace function public.current_item() returns jsonb
language sql stable security definer set search_path = scoped, public, private as $$
  select jsonb_build_object(
    'round', i.round, 'idx', i.idx, 'kind', i.kind,
    'prompt', case when i.kind like 'final%' and g.phase = 'play' and g.step = 0 then i.prompt - 'question' else i.prompt end,
    'options', private._options(i.meta, i.options),
    'meta', i.meta - 'code' - 'hint',
    'solution', case when g.phase = 'reveal' then i.solution end)
  from items i join game g on g.id = 1
  where i.round = g.round and i.idx = g.item and g.phase in ('play','reveal') and g.round <> 6;
$$;

create or replace function public.cast_table_vote(p_respondent uuid, p_choice int) returns jsonb
language plpgsql volatile security definer set search_path = scoped, public, private as $$
declare r text := private._room(); g game; it items; opt jsonb;
begin
  if r is null or r = '' or r = 'BANK' or not exists (select 1 from public.rooms where code = r) then
    raise exception 'sala desconocida' using errcode = 'P0001';
  end if;
  perform _enter(r);
  select * into g from game where id = 1;
  if g.round <> 3 or g.phase <> 'play' or g.step <> 0 then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  if g.timer_ends_at is not null and now() > g.timer_ends_at + interval '1.5 seconds' then
    return jsonb_build_object('ok', false, 'reason', 'late');
  end if;
  select * into it from items where round = 3 and idx = g.item;
  opt := private._options(it.meta, it.options) -> p_choice;
  if opt is null then return jsonb_build_object('ok', false, 'reason', 'choice'); end if;
  insert into survey_responses(respondent, idx, name, answer, epoch)
  values (p_respondent, g.item, '·', opt->>'es', g.survey_epoch)
  on conflict (room, respondent, idx) do update set answer = excluded.answer, epoch = excluded.epoch, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- Sala nueva con el nivel elegido: solo cambian las preguntas de la ronda 3.
drop function if exists public.create_room();
create or replace function public.create_room(p_level text default 'familia') returns jsonb
language plpgsql volatile security definer set search_path = public, private, extensions as $$
declare c text; s text := encode(gen_random_bytes(9), 'base64'); lv text := case when p_level = 'adultos' then 'adultos' else 'familia' end;
begin
  s := translate(s, '+/=', 'xyz');
  delete from rooms where code <> 'BANK' and last_active < now() - interval '30 days';
  loop
    c := _code();
    exit when not exists (select 1 from rooms where code = c) and c <> 'BANK';
  end loop;
  insert into rooms(code, hash) values (c, crypt(s, gen_salt('bf')));
  insert into game(room) values (c);
  insert into items(room, round, idx, kind, prompt, options, solution, meta)
    select c, round, idx, kind, prompt, options, solution, meta from items where room = 'BANK' and round <> 3;
  insert into items(room, round, idx, kind, prompt, options, solution, meta)
    select c, 3, (row_number() over (order by idx) - 1)::int, kind, prompt, options, solution, meta
    from items where room = 'BANK' and round = 3 and coalesce(meta->>'level', 'familia') = lv;
  return jsonb_build_object('code', c, 'key', c || ':' || s, 'level', lv);
end $$;
grant execute on function public.create_room(text) to anon, authenticated;

delete from public.items where room = 'BANK' and round = 3;
insert into public.items(room, round, idx, kind, prompt, options, solution, meta)
select 'BANK', 3, v.idx, 'survey', jsonb_build_object('es', v.es), null, null, jsonb_build_object('vote', 'people', 'level', v.lv)
from (values
  (0, 'familia', '¿Quién es más probable que se duerma antes de las campanadas?'),
  (1, 'familia', '¿Quién es más probable que llegue tarde a la cena de Navidad?'),
  (2, 'familia', '¿Quién es más probable que compre los regalos el mismo día 24?'),
  (3, 'familia', '¿Quién es más probable que se coma el último turrón sin preguntar?'),
  (4, 'familia', '¿Quién es más probable que llore viendo una película de Navidad?'),
  (5, 'familia', '¿Quién es más probable que se pierda yendo a casa de alguien?'),
  (6, 'adultos', '¿Quién es más probable que le escriba a su ex a las tres de la mañana?'),
  (7, 'adultos', '¿Quién es más probable que acabe la noche bailando encima de una mesa?'),
  (8, 'adultos', '¿Quién es más probable que mañana no se acuerde de nada?'),
  (9, 'adultos', '¿Quién es más probable que se líe con alguien en Nochevieja?'),
  (10, 'adultos', '¿Quién es más probable que tenga el historial de búsqueda más turbio?'),
  (11, 'adultos', '¿Quién es más probable que haya stalkeado a su ex esta semana?')
) as v(idx, lv, es);
