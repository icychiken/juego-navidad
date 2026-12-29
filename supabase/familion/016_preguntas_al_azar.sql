-- Familion: cada sala recibe unas cuantas preguntas del banco al azar, no todas.
--   * create_room acepta p_seen: lo que esta tele ya ha enseñado ('ronda:número' del banco, de más antigua a
--     más reciente). Primero salen las que no ha visto; si faltan, las que hace más tiempo que salieron.
--   * Cada pregunta copiada lleva en meta.ref su número del banco: así la tele puede recordarla.
--   * Reiniciar una partida ya empezada también cambia las preguntas (y borra la encuesta, que era de las otras).
--   * Los dibujos se quedan sin pista (lo pidió Lucas).
-- Las páginas abiertas con la versión anterior siguen creando salas. Se puede ejecutar más de una vez.
begin;

create or replace function private._deal(p_code text, p_mode text, p_level text, p_difficulty text, p_seen text[]) returns void
language sql volatile set search_path = public, private as $$
  insert into items(room, round, idx, kind, prompt, options, solution, meta)
  select p_code, round, (row_number() over (partition by round order by random()) - 1)::int, kind, prompt, options, solution,
         coalesce(meta, '{}') || jsonb_build_object('ref', round || ':' || idx)
  from (
    select b.*, row_number() over (
      partition by b.round, case when b.round = 7 then b.kind end
      order by array_position(p_seen, b.round || ':' || b.idx) nulls first, random()) as pick
    from items b
    where b.room = 'BANK' and case
      when b.round in (1, 7) then coalesce(b.meta->>'difficulty', 'facil') = p_difficulty
      when b.round = 3 then coalesce(b.meta->>'level', 'familia') = p_level
      when b.round = 5 then coalesce(b.meta->>'level', 'familia') = p_mode
      else true end
  ) x
  where pick <= case round
    when 1 then 10
    when 2 then 14
    when 3 then case when p_level = 'adultos' then 7 else 6 end
    when 4 then 12
    when 5 then 4
    when 7 then case when kind = 'final_year' then 2 else 4 end
    else 1000 end;
$$;
revoke all on function private._deal(text, text, text, text, text[]) from public;

drop function if exists public.create_room(text, text, text);
create or replace function public.create_room(p_level text default 'familia', p_mode text default 'familia', p_difficulty text default 'facil', p_seen text[] default null) returns jsonb
language plpgsql volatile security definer set search_path = public, private, extensions as $$
declare
  c text; s text := encode(gen_random_bytes(9), 'base64');
  md text := case when p_level = 'adultos' or p_mode = 'amigos' then 'amigos' else 'familia' end;
  lv text := case when p_level = 'adultos' then 'adultos' else md end;
  df text := case when p_difficulty in ('intermedio', 'dificil', 'extremo') then p_difficulty else 'facil' end;
begin
  s := translate(s, '+/=', 'xyz');
  delete from rooms where code <> 'BANK' and last_active < now() - interval '30 days';
  loop
    c := _code();
    exit when not exists (select 1 from rooms where code = c) and c <> 'BANK';
  end loop;
  insert into rooms(code, hash) values (c, crypt(s, gen_salt('bf')));
  insert into game(room, mode, difficulty) values (c, md, df);
  perform _deal(c, md, lv, df, p_seen[1:1000]);
  return jsonb_build_object('code', c, 'key', c || ':' || s, 'level', lv, 'mode', md, 'difficulty', df);
end $$;
grant execute on function public.create_room(text, text, text, text[]) to anon, authenticated;

create or replace function public.host_reset(p text) returns void
language plpgsql volatile security definer set search_path = scoped, public, private as $$
declare r text; g game; lv text; seen text[];
begin
  perform _host(p);
  r := private._room();
  select * into g from game where id = 1;
  delete from votes where true; delete from answers where true; delete from score_events where true; delete from answer_counts where true;
  if g.round > 0 then
    select max(meta->>'level') into lv from items where round = 3;
    select array_agg(meta->>'ref') into seen from items where meta ? 'ref';
    delete from items where true;
    delete from survey_responses where true;
    perform private._deal(r, g.mode, coalesce(lv, g.mode), g.difficulty, seen);
  end if;
  update pairs set joined = false, team_name = null, emoji = null, turron_round = null where true;
  update pair_secrets set token = gen_random_uuid(), join_code = _code() where true;
  update game set round = 0, phase = 'intro', item = 0, step = 0, item_started_at = null, timer_ends_at = null,
    scoreboard_hidden = false, drawer_pair = null, lobby_stage = 'qr', race = null, updated_at = now() where id = 1;
end $$;

-- Los dibujos ya no llevan pista.
update public.items set meta = meta - 'pista' where room = 'BANK' and round = 4;

notify pgrst, 'reload schema';
commit;
