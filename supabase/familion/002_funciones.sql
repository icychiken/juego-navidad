-- Familion: funciones del juego. Son las del juego familiar con dos cambios:
--  * search_path empieza por `scoped`, así que cada consulta ve solo la sala actual;
--  * _pair (teléfonos) y _host (panel y tele) fijan la sala antes de nada.

-- ---------- Ayudantes ----------
create or replace function private._norm(t text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(lower(translate(coalesce(t,''),
    'áàäâãéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ·', 'aaaaaeeeeiiiiooooouuuuncAAAAAEEEEIIIIOOOOOUUUUNC.')), '[^a-z0-9]', '', 'g');
$$;

create or replace function private._code() returns text
language sql volatile set search_path = public as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random()*24)::int, 1), '') from generate_series(1,4);
$$;

-- Teléfonos: el token dice la pareja y su sala. Si el cliente mandó otra sala, se rechaza.
create or replace function private._pair(p_token uuid) returns uuid
language plpgsql volatile security definer set search_path = public, private as $$
declare pid uuid; r text; hdr text := upper(nullif(current_setting('request.headers', true), '')::json->>'x-room');
begin
  select pair_id, room into pid, r from public.pair_secrets where token = p_token;
  if pid is null or (hdr is not null and hdr <> r) then raise exception 'pareja desconocida' using errcode = 'P0001'; end if;
  perform _enter(r);
  return pid;
end $$;

-- Panel y tele: la clave es "ABCD:secreto".
create or replace function private._host(p text) returns void
language plpgsql volatile security definer set search_path = public, private, extensions as $$
declare r text := upper(split_part(coalesce(p,''), ':', 1)); s text := split_part(coalesce(p,''), ':', 2);
begin
  if not exists (select 1 from public.rooms where code = r and hash = crypt(s, hash)) then
    raise exception 'clave incorrecta' using errcode = 'P0001';
  end if;
  perform _enter(r);
  update public.rooms set last_active = now() where code = r and last_active < now() - interval '5 minutes';
end $$;

create or replace function private._score(pid uuid) returns int
language sql stable security definer set search_path = scoped, public as $$
  select coalesce(sum(points),0)::int from score_events where pair_id = pid;
$$;

create or replace function private._on_pair_insert() returns trigger
language plpgsql security definer set search_path = public, private as $$
begin
  insert into public.pair_secrets(pair_id, room, join_code) values (new.id, new.room, _code());
  return new;
end $$;
create trigger pairs_secret after insert on public.pairs for each row execute function private._on_pair_insert();

create or replace function private._on_answer_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.answer_counts(room, round, idx, kind, n)
  values (new.room, new.round, new.idx, case when tg_op = 'INSERT' then 'a' else 'u' end, 1)
  on conflict (room, round, idx, kind) do update set n = answer_counts.n + 1;
  return new;
end $$;
create trigger answers_count after insert or update on public.answers for each row execute function private._on_answer_change();

create or replace function private._on_vote_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.answer_counts(room, round, idx, kind, n) values (new.room, new.round, new.idx, 'v', 1)
  on conflict (room, round, idx, kind) do update set n = answer_counts.n + 1;
  return new;
end $$;
create trigger votes_count after insert on public.votes for each row execute function private._on_vote_insert();

-- ---------- Salas ----------
-- Crea una partida: código de 4 letras, clave del anfitrión y las preguntas del banco.
create or replace function public.create_room() returns jsonb
language plpgsql volatile security definer set search_path = public, private, extensions as $$
declare c text; s text := encode(gen_random_bytes(9), 'base64');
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
    select c, round, idx, kind, prompt, options, solution, meta from items where room = 'BANK';
  return jsonb_build_object('code', c, 'key', c || ':' || s);
end $$;

create or replace function public.room_exists(p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from rooms where code = upper(trim(p_code)) and code <> 'BANK');
$$;

-- ---------- Teléfonos ----------
create or replace function public.server_now() returns timestamptz language sql stable as $$ select now() $$;

create or replace function public.join_pair(p_pair uuid, p_code text default null) returns uuid
language plpgsql security definer set search_path = scoped, public, private as $$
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
language plpgsql security definer set search_path = scoped, public, private as $$
declare pid uuid := _pair(p_token);
begin
  update pairs set team_name = left(trim(p_name), 28), emoji = left(p_emoji, 8) where id = pid;
end $$;

create or replace function public.my_status(p_token uuid) returns jsonb
language plpgsql volatile security definer set search_path = scoped, public, private as $$
declare pid uuid := _pair(p_token); g game; p pairs; a jsonb; v bigint;
begin
  select * into g from game where id = 1;
  select * into p from pairs where id = pid;
  select payload into a from answers where pair_id = pid and round = g.round and idx = g.item;
  select answer_id into v from votes where voter = pid and round = g.round and idx = g.item;
  return jsonb_build_object('pair', to_jsonb(p) - 'room', 'score', _score(pid), 'answer', a, 'vote', v);
end $$;

create or replace function public.use_turron(p_token uuid) returns jsonb
language plpgsql security definer set search_path = scoped, public, private as $$
declare pid uuid := _pair(p_token); g game;
begin
  select * into g from game where id = 1;
  if g.round not between 1 and 6 or g.phase <> 'intro' then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  update pairs set turron_round = g.round where id = pid and turron_round is null;
  if not found then return jsonb_build_object('ok', false, 'reason', 'used'); end if;
  return jsonb_build_object('ok', true, 'round', g.round);
end $$;

create or replace function public.current_item() returns jsonb
language sql stable security definer set search_path = scoped, public, private as $$
  select jsonb_build_object(
    'round', i.round, 'idx', i.idx, 'kind', i.kind,
    'prompt', case when i.kind like 'final%' and g.phase = 'play' and g.step = 0 then i.prompt - 'question' else i.prompt end,
    'options', i.options,
    'meta', i.meta - 'code' - 'hint',
    'solution', case when g.phase = 'reveal' then i.solution end)
  from items i join game g on g.id = 1
  where i.round = g.round and i.idx = g.item and g.phase in ('play','reveal') and g.round <> 6;
$$;

create or replace function public.race_picks() returns jsonb
language sql stable security definer set search_path = scoped, public, private as $$
  select coalesce(jsonb_agg(jsonb_build_object('pair_id', pair_id, 'horse', (payload->>'horse')::int, 'bet', payload ? 'bet')), '[]')
  from answers where round = 6 and idx = 0 and payload ? 'horse';
$$;

create or replace function public.my_secret_word(p_token uuid) returns jsonb
language plpgsql volatile security definer set search_path = scoped, public, private as $$
declare pid uuid := _pair(p_token); g game; w jsonb;
begin
  select * into g from game where id = 1;
  if g.round <> 4 or g.drawer_pair is distinct from pid or g.phase not in ('play','reveal') then return null; end if;
  select solution -> 'word' into w from items where round = 4 and idx = g.item;
  return w;
end $$;

create or replace function public.submit_answer(p_token uuid, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = scoped, public, private as $$
declare pid uuid := _pair(p_token); g game; total int; bet int; arr jsonb; h int;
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
    from (select x from jsonb_array_elements_text(coalesce(p_payload->'answers','[]')) as x where trim(x) <> '' limit 1) s;
    insert into answers(pair_id, round, idx, payload) values (pid, 3, g.item, jsonb_build_object('answers', arr))
    on conflict (pair_id, round, idx) do update set payload = excluded.payload, updated_at = now();
  elsif g.round = 4 then
    if pid = g.drawer_pair then return jsonb_build_object('ok', false, 'reason', 'drawer'); end if;
    insert into answers(pair_id, round, idx, payload)
    values (pid, 4, g.item, jsonb_build_object('guesses', jsonb_build_array(jsonb_build_object('text', left(trim(p_payload->>'text'), 40), 'at', now()))))
    on conflict (pair_id, round, idx) do update
      set payload = jsonb_set(answers.payload, '{guesses}', coalesce(answers.payload->'guesses','[]') || (excluded.payload->'guesses')), updated_at = now();
  elsif g.round = 5 then
    if g.step <> 0 then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
    insert into answers(pair_id, round, idx, payload) values (pid, 5, g.item, jsonb_build_object('text', left(trim(p_payload->>'text'), 90)))
    on conflict (pair_id, round, idx) do update set payload = excluded.payload, updated_at = now();
  elsif g.round = 6 then
    if g.step = 0 then
      h := (p_payload->>'horse')::int;
      if h is null or h < 0 or h > 5 then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
      perform pg_advisory_xact_lock(hashtext(private._room()));
      if exists (select 1 from answers where round = 6 and idx = 0 and pair_id <> pid and (payload->>'horse')::int = h) then
        return jsonb_build_object('ok', false, 'reason', 'taken');
      end if;
      insert into answers(pair_id, round, idx, payload) values (pid, 6, 0, jsonb_build_object('horse', h))
      on conflict (pair_id, round, idx) do update set payload = answers.payload || jsonb_build_object('horse', h), updated_at = now();
    elsif g.step = 1 then
      total := greatest(_score(pid), 0);
      bet := coalesce((p_payload->>'bet')::int, 0);
      bet := case when total < 200 then total else greatest(200, least(bet, total)) end;
      if not exists (select 1 from answers where pair_id = pid and round = 6 and idx = 0 and payload ? 'horse') then
        return jsonb_build_object('ok', false, 'reason', 'nohorse');
      end if;
      update answers set payload = payload || jsonb_build_object('bet', bet), updated_at = now() where pair_id = pid and round = 6 and idx = 0;
    else
      return jsonb_build_object('ok', false, 'reason', 'closed');
    end if;
  elsif g.round = 7 then
    if g.step = 0 then
      total := _score(pid);
      bet := greatest(0, least(coalesce((p_payload->>'bet')::int, 0), 300, greatest(total, 0)));
      insert into answers(pair_id, round, idx, payload) values (pid, 7, g.item, jsonb_build_object('bet', bet))
      on conflict (pair_id, round, idx) do update set payload = answers.payload || jsonb_build_object('bet', bet), updated_at = now();
    elsif g.step = 1 then
      insert into answers(pair_id, round, idx, payload) values (pid, 7, g.item, jsonb_build_object('bet', 0, 'text', left(trim(p_payload->>'text'), 60)))
      on conflict (pair_id, round, idx) do update set payload = answers.payload || jsonb_build_object('text', left(trim(p_payload->>'text'), 60)), updated_at = now();
    else
      return jsonb_build_object('ok', false, 'reason', 'closed');
    end if;
  else
    return jsonb_build_object('ok', false, 'reason', 'closed');
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.vote_options(p_token uuid) returns jsonb
language plpgsql volatile security definer set search_path = scoped, public, private as $$
declare pid uuid := _pair(p_token); g game;
begin
  select * into g from game where id = 1;
  if g.round <> 5 or g.step <> 1 or g.phase <> 'play' then return '[]'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'text', a.payload->>'text') order by md5(a.id::text))
    from answers a where a.round = 5 and a.idx = g.item and a.pair_id <> pid and coalesce(a.payload->>'text','') <> ''), '[]');
end $$;

create or replace function public.cast_vote(p_token uuid, p_answer bigint) returns jsonb
language plpgsql security definer set search_path = scoped, public, private as $$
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

-- ---------- Encuesta familiar (por sala) y opiniones ----------
create or replace function public.survey_questions() returns jsonb
language sql stable security definer set search_path = scoped, public, private as $$
  select jsonb_build_object('open', (select survey_open from game where id = 1),
    'questions', coalesce((select jsonb_agg(jsonb_build_object('idx', idx, 'prompt', prompt) order by idx) from items where round = 3), '[]'));
$$;

create or replace function public.my_survey(p_respondent uuid) returns jsonb
language sql stable security definer set search_path = scoped, public, private as $$
  select jsonb_build_object(
    'name', (select name from survey_responses s, game g where g.id = 1 and s.respondent = p_respondent and s.epoch = g.survey_epoch limit 1),
    'answers', coalesce((select jsonb_agg(jsonb_build_object('idx', idx, 'answer', answer))
                         from survey_responses s, game g where g.id = 1 and s.respondent = p_respondent and s.epoch = g.survey_epoch), '[]'));
$$;

create or replace function public.submit_survey(p_respondent uuid, p_name text, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = scoped, public, private as $$
declare r jsonb; n int := 0; ep int;
begin
  if private._room() is null or not exists (select 1 from game where id = 1) then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  select survey_epoch into ep from game where id = 1;
  if not (select survey_open from game where id = 1) then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  if coalesce(trim(p_name), '') = '' then return jsonb_build_object('ok', false, 'reason', 'name'); end if;
  for r in select * from jsonb_array_elements(coalesce(p_answers, '[]')) loop
    if coalesce(trim(r->>'answer'), '') <> '' and exists (select 1 from items where round = 3 and idx = (r->>'idx')::int) then
      insert into survey_responses(respondent, idx, name, answer, epoch)
      values (p_respondent, (r->>'idx')::int, left(trim(p_name), 40), left(trim(r->>'answer'), 80), ep)
      on conflict (room, respondent, idx) do update
        set answer = excluded.answer, name = excluded.name, epoch = ep,
            created_at = case when survey_responses.epoch <> ep then now() else survey_responses.created_at end, updated_at = now();
      n := n + 1;
    end if;
  end loop;
  update survey_responses set name = left(trim(p_name), 40) where respondent = p_respondent and epoch = ep;
  return jsonb_build_object('ok', true, 'saved', n);
end $$;

create or replace function public.submit_feedback(p_respondent uuid, p_liked text, p_change text, p_would_pay text, p_price text, p_email text, p_notify boolean, p_source text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare em text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  if p_respondent is null then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  if em is not null and (length(em) > 120 or em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then return jsonb_build_object('ok', false, 'reason', 'email'); end if;
  if em is not null and not coalesce(p_notify, false) then return jsonb_build_object('ok', false, 'reason', 'consent'); end if;
  if coalesce(trim(p_liked), '') = '' and coalesce(trim(p_change), '') = '' and p_would_pay is null and em is null then
    return jsonb_build_object('ok', false, 'reason', 'empty');
  end if;
  insert into feedback(respondent, liked, change, would_pay, price, email, notify, source)
  values (p_respondent, left(trim(coalesce(p_liked, '')), 600), left(trim(coalesce(p_change, '')), 600),
          case when p_would_pay in ('no', 'quizas', 'si') then p_would_pay end,
          case when p_would_pay in ('quizas', 'si') and p_price in ('<3', '3-5', '5-10', '>10') then p_price end,
          em, em is not null, left(coalesce(p_source, ''), 40))
  on conflict (respondent) do update set liked = excluded.liked, change = excluded.change, would_pay = excluded.would_pay,
    price = excluded.price, email = excluded.email, notify = excluded.notify, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.my_feedback(p_respondent uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(f) - 'respondent' - 'source' - 'created_at' - 'updated_at' from feedback f where respondent = p_respondent;
$$;

-- ---------- Panel y tele (clave de la sala) ----------
create or replace function public.host_check(p text) returns boolean
language plpgsql volatile security definer set search_path = public, extensions as $$
declare r text := upper(split_part(coalesce(p,''), ':', 1)); s text := split_part(coalesce(p,''), ':', 2);
begin
  return exists (select 1 from rooms where code = r and hash = crypt(s, hash));
end $$;

create or replace function public.host_set_game(p text, patch jsonb) returns jsonb
language plpgsql security definer set search_path = scoped, public, private as $$
declare g game; e jsonb := patch -> 'expect';
begin
  perform _host(p);
  select * into g from game where id = 1 for update;
  if e is not null and (
       (e ? 'round' and (e->>'round')::int <> g.round) or (e ? 'phase' and e->>'phase' <> g.phase) or
       (e ? 'item'  and (e->>'item')::int <> g.item) or (e ? 'step'  and (e->>'step')::int <> g.step)) then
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
    race = case
      when (patch->>'race_start')::boolean then jsonb_build_object(
        'order', (select jsonb_agg(h order by random()) from generate_series(0, 5) h),
        'seed', floor(random() * 2147483647)::int, 'started_at', now())
      when (patch->>'race_clear')::boolean then null else race end,
    updated_at = now()
  where id = 1
  returning * into g;
  return to_jsonb(g);
end $$;

create or replace function public.host_pairs(p text) returns jsonb
language plpgsql volatile security definer set search_path = scoped, public, private as $$
begin
  perform _host(p);
  return coalesce((select jsonb_agg((to_jsonb(x) - 'room') || jsonb_build_object('join_code', s.join_code, 'token', s.token) order by x.slot)
    from pairs x join pair_secrets s on s.pair_id = x.id), '[]');
end $$;

create or replace function public.host_save_pairs(p text, list jsonb) returns jsonb
language plpgsql security definer set search_path = scoped, public, private as $$
declare r jsonb;
begin
  perform _host(p);
  delete from pairs where id not in (select (x->>'id')::uuid from jsonb_array_elements(list) x where x ? 'id' and x->>'id' <> '');
  for r in select * from jsonb_array_elements(list) loop
    if r ? 'id' and r->>'id' <> '' then
      update pairs set members = coalesce(r->>'members', ''), slot = (r->>'slot')::int, is_bot = coalesce((r->>'is_bot')::boolean, false) where id = (r->>'id')::uuid;
    else
      insert into pairs(members, slot, is_bot) values (coalesce(r->>'members', ''), (r->>'slot')::int, coalesce((r->>'is_bot')::boolean, false));
    end if;
  end loop;
  return host_pairs(p);
end $$;

create or replace function public.host_items(p text, p_round int) returns jsonb
language plpgsql volatile security definer set search_path = scoped, public, private as $$
begin
  perform _host(p);
  return coalesce((select jsonb_agg(to_jsonb(i) - 'room' order by i.idx) from items i where i.round = p_round), '[]');
end $$;

create or replace function public.host_answers(p text, p_round int) returns jsonb
language plpgsql volatile security definer set search_path = scoped, public, private as $$
begin
  perform _host(p);
  return coalesce((select jsonb_agg(to_jsonb(a) - 'room' order by a.id) from answers a where a.round = p_round), '[]');
end $$;

create or replace function public.host_votes(p text, p_round int) returns jsonb
language plpgsql volatile security definer set search_path = scoped, public, private as $$
begin
  perform _host(p);
  return coalesce((select jsonb_agg(to_jsonb(v) - 'room') from votes v where v.round = p_round), '[]');
end $$;

create or replace function public.host_set_scores(p text, p_tag text, events jsonb) returns void
language plpgsql security definer set search_path = scoped, public, private as $$
begin
  perform _host(p);
  delete from score_events where tag = p_tag;
  insert into score_events(pair_id, round, points, tag, reason)
  select (e->>'pair_id')::uuid, (e->>'round')::int, (e->>'points')::int, p_tag, e->>'reason'
  from jsonb_array_elements(coalesce(events,'[]')) e
  where (e->>'points')::int <> 0 and exists (select 1 from pairs where id = (e->>'pair_id')::uuid);
end $$;

create or replace function public.host_patch_answer(p text, p_id bigint, p_patch jsonb) returns void
language plpgsql security definer set search_path = scoped, public, private as $$
begin
  perform _host(p);
  update answers set payload = payload || jsonb_build_object('host', coalesce(payload->'host','{}') || p_patch), updated_at = now() where id = p_id;
end $$;

create or replace function public.host_set_answer(p text, p_pair uuid, p_round int, p_idx int, p_payload jsonb) returns void
language plpgsql security definer set search_path = scoped, public, private as $$
begin
  perform _host(p);
  if not exists (select 1 from pairs where id = p_pair) then return; end if;
  insert into answers(pair_id, round, idx, payload) values (p_pair, p_round, p_idx, p_payload)
  on conflict (pair_id, round, idx) do update set payload = answers.payload || excluded.payload, updated_at = now();
end $$;

create or replace function public.host_set_board(p text, p_idx int, p_board jsonb) returns void
language plpgsql security definer set search_path = scoped, public, private as $$
begin
  perform _host(p);
  update items set solution = coalesce(solution, '{}'::jsonb) || jsonb_build_object('board', p_board) where round = 3 and idx = p_idx;
end $$;

create or replace function public.host_undo_score(p text) returns void
language plpgsql security definer set search_path = scoped, public, private as $$
begin
  perform _host(p);
  delete from score_events where id = (select max(id) from score_events);
end $$;

create or replace function public.host_reset(p text) returns void
language plpgsql security definer set search_path = scoped, public, private as $$
begin
  perform _host(p);
  delete from votes where true; delete from answers where true; delete from score_events where true; delete from answer_counts where true;
  update pairs set joined = false, team_name = null, emoji = null, turron_round = null where true;
  update pair_secrets set token = gen_random_uuid(), join_code = _code() where true;
  update game set round = 0, phase = 'intro', item = 0, step = 0, item_started_at = null, timer_ends_at = null,
    scoreboard_hidden = false, drawer_pair = null, lobby_stage = 'qr', race = null, updated_at = now() where id = 1;
end $$;

create or replace function public.host_change_pin(p text, p_new text) returns void
language plpgsql security definer set search_path = public, private, extensions as $$
begin
  perform _host(p);
  if length(coalesce(p_new,'')) < 4 then raise exception 'clave demasiado corta' using errcode = 'P0001'; end if;
  update rooms set hash = crypt(p_new, gen_salt('bf')) where code = private._room();
end $$;

create or replace function public.host_survey(p text) returns jsonb
language plpgsql volatile security definer set search_path = scoped, public, private as $$
begin
  perform _host(p);
  return coalesce((select jsonb_agg(jsonb_build_object('respondent', respondent, 'idx', idx, 'name', name, 'answer', answer) order by idx, s.created_at)
                   from survey_responses s, game g where g.id = 1 and s.epoch = g.survey_epoch), '[]');
end $$;

create or replace function public.host_clear_survey(p text) returns void
language plpgsql security definer set search_path = scoped, public, private as $$
begin
  perform _host(p);
  update game set survey_epoch = survey_epoch + 1, updated_at = now() where id = 1;
end $$;

create or replace function public.host_set_survey_open(p text, p_open boolean) returns void
language plpgsql security definer set search_path = scoped, public, private as $$
begin
  perform _host(p);
  update game set survey_open = p_open, updated_at = now() where id = 1;
end $$;

-- Las opiniones son de todo Familion: no se enseñan a los anfitriones de cada sala.
create or replace function public.host_feedback(p text) returns jsonb
language plpgsql volatile security definer set search_path = public, private as $$
begin
  perform _host(p);
  return '[]'::jsonb;
end $$;

-- Las funciones solo se llaman por la API con la clave pública; nada más está expuesto.
revoke execute on all functions in schema private from public, anon, authenticated;
