-- Familion: juego individual, ronda de tarareo, dibujos difíciles con pista y final sin tope.
delete from public.items where room = 'BANK' and round in (2, 4);
insert into public.items(room, round, idx, kind, prompt, options, solution, meta) values
('BANK',2,0,'hum','{}'::jsonb,null,'{"song": {"title": "Despacito", "artist": "Luis Fonsi y Daddy Yankee", "year": 2017}, "accept_title": [], "accept_artist": ["luis fonsi", "fonsi", "daddy yankee"]}'::jsonb,'{}'::jsonb),
('BANK',2,1,'hum','{}'::jsonb,null,'{"song": {"title": "Dancing Queen", "artist": "ABBA", "year": 1976}, "accept_title": [], "accept_artist": ["abba"]}'::jsonb,'{}'::jsonb),
('BANK',2,2,'hum','{}'::jsonb,null,'{"song": {"title": "Waka Waka (Esto es África)", "artist": "Shakira", "year": 2010}, "accept_title": ["waka waka", "esto es africa"], "accept_artist": []}'::jsonb,'{}'::jsonb),
('BANK',2,3,'hum','{}'::jsonb,null,'{"song": {"title": "Wannabe", "artist": "Spice Girls", "year": 1996}, "accept_title": [], "accept_artist": ["las spice girls", "spice girls"]}'::jsonb,'{}'::jsonb),
('BANK',2,4,'hum','{}'::jsonb,null,'{"song": {"title": "Aserejé", "artist": "Las Ketchup", "year": 2002}, "accept_title": ["asereje", "the ketchup song"], "accept_artist": ["ketchup", "las ketchup"]}'::jsonb,'{}'::jsonb),
('BANK',2,5,'hum','{}'::jsonb,null,'{"song": {"title": "Y.M.C.A.", "artist": "Village People", "year": 1978}, "accept_title": ["ymca"], "accept_artist": ["village people"]}'::jsonb,'{}'::jsonb),
('BANK',2,6,'hum','{}'::jsonb,null,'{"song": {"title": "Livin'' la Vida Loca", "artist": "Ricky Martin", "year": 1999}, "accept_title": ["la vida loca", "livin la vida loca"], "accept_artist": []}'::jsonb,'{}'::jsonb),
('BANK',2,7,'hum','{}'::jsonb,null,'{"song": {"title": "Hey Jude", "artist": "The Beatles", "year": 1968}, "accept_title": [], "accept_artist": ["beatles", "los beatles"]}'::jsonb,'{}'::jsonb),
('BANK',2,8,'hum','{}'::jsonb,null,'{"song": {"title": "Bailando", "artist": "Enrique Iglesias", "year": 2014}, "accept_title": [], "accept_artist": ["enrique"]}'::jsonb,'{}'::jsonb),
('BANK',2,9,'hum','{}'::jsonb,null,'{"song": {"title": "Smells Like Teen Spirit", "artist": "Nirvana", "year": 1991}, "accept_title": ["teen spirit"], "accept_artist": []}'::jsonb,'{}'::jsonb),
('BANK',2,10,'hum','{}'::jsonb,null,'{"song": {"title": "Gasolina", "artist": "Daddy Yankee", "year": 2004}, "accept_title": [], "accept_artist": []}'::jsonb,'{}'::jsonb),
('BANK',2,11,'hum','{}'::jsonb,null,'{"song": {"title": "Shape of You", "artist": "Ed Sheeran", "year": 2017}, "accept_title": [], "accept_artist": ["sheeran"]}'::jsonb,'{}'::jsonb),
('BANK',2,12,'hum','{}'::jsonb,null,'{"song": {"title": "Mediterráneo", "artist": "Joan Manuel Serrat", "year": 1971}, "accept_title": ["mediterraneo"], "accept_artist": ["serrat"]}'::jsonb,'{}'::jsonb),
('BANK',2,13,'hum','{}'::jsonb,null,'{"song": {"title": "Blinding Lights", "artist": "The Weeknd", "year": 2019}, "accept_title": [], "accept_artist": ["weeknd", "the weekend", "weekend"]}'::jsonb,'{}'::jsonb),
('BANK',4,0,'draw','{}'::jsonb,null,'{"word": {"es": "Eclipse", "en": "Eclipse"}, "accept": ["eclipse", "eclipse solar", "eclipse lunar"]}'::jsonb,'{"pista": {"es": "Pasa en el cielo, y no todos los días"}}'::jsonb),
('BANK',4,1,'draw','{}'::jsonb,null,'{"word": {"es": "Paracaídas", "en": "Parachute"}, "accept": ["paracaidas", "paracaidista", "parachute"]}'::jsonb,'{"pista": {"es": "Te salva si saltas desde muy alto"}}'::jsonb),
('BANK',4,2,'draw','{}'::jsonb,null,'{"word": {"es": "Terremoto", "en": "Earthquake"}, "accept": ["terremoto", "seismo", "sismo", "temblor", "earthquake"]}'::jsonb,'{"pista": {"es": "La tierra se pone nerviosa"}}'::jsonb),
('BANK',4,3,'draw','{}'::jsonb,null,'{"word": {"es": "Sonámbulo", "en": "Sleepwalker"}, "accept": ["sonambulo", "sonambula", "sonambulismo", "sleepwalker"]}'::jsonb,'{"pista": {"es": "Pasea sin estar despierto"}}'::jsonb),
('BANK',4,4,'draw','{}'::jsonb,null,'{"word": {"es": "Atasco", "en": "Traffic jam"}, "accept": ["atasco", "embotellamiento", "trafico", "caravana", "traffic jam"]}'::jsonb,'{"pista": {"es": "Lo odias en hora punta"}}'::jsonb),
('BANK',4,5,'draw','{}'::jsonb,null,'{"word": {"es": "Huella dactilar", "en": "Fingerprint"}, "accept": ["huella dactilar", "huella", "huellas", "dactilar", "fingerprint"]}'::jsonb,'{"pista": {"es": "La tienes en la punta de los dedos"}}'::jsonb),
('BANK',4,6,'draw','{}'::jsonb,null,'{"word": {"es": "Resaca", "en": "Hangover"}, "accept": ["resaca", "hangover"]}'::jsonb,'{"pista": {"es": "El precio de la noche anterior"}}'::jsonb),
('BANK',4,7,'draw','{}'::jsonb,null,'{"word": {"es": "Mudanza", "en": "Moving house"}, "accept": ["mudanza", "mudarse"]}'::jsonb,'{"pista": {"es": "Cajas, cajas y más cajas"}}'::jsonb),
('BANK',4,8,'draw','{}'::jsonb,null,'{"word": {"es": "Ascensor", "en": "Lift"}, "accept": ["ascensor", "elevador", "lift", "elevator"]}'::jsonb,'{"pista": {"es": "Sube y baja sin escalones"}}'::jsonb),
('BANK',4,9,'draw','{}'::jsonb,null,'{"word": {"es": "Tatuaje", "en": "Tattoo"}, "accept": ["tatuaje", "tattoo", "tatuar"]}'::jsonb,'{"pista": {"es": "Para toda la vida, en la piel"}}'::jsonb),
('BANK',4,10,'draw','{}'::jsonb,null,'{"word": {"es": "Agujero negro", "en": "Black hole"}, "accept": ["agujero negro", "black hole"]}'::jsonb,'{"pista": {"es": "Ni la luz se escapa"}}'::jsonb),
('BANK',4,11,'draw','{}'::jsonb,null,'{"word": {"es": "Selfi", "en": "Selfie"}, "accept": ["selfi", "selfie", "autofoto"]}'::jsonb,'{"pista": {"es": "Una foto con el brazo estirado"}}'::jsonb);

update public.items set kind = 'final_year',
  prompt = '{"category": {"es": "Tecnología"}, "question": {"es": "¿En qué año salió a la venta el primer iPhone?"}}'::jsonb,
  solution = '{"year": 2007, "accept": ["2007"], "display": {"es": "2007"}}'::jsonb
where room = 'BANK' and round = 7 and idx = 2;
update public.items set kind = 'final_year',
  solution = '{"year": 1989, "accept": ["1989"], "display": {"es": "1989"}}'::jsonb
where room = 'BANK' and round = 7 and idx = 5;

create or replace function public.my_secret_word(p_token uuid)
 returns jsonb language plpgsql security definer set search_path to 'scoped', 'public', 'private'
as $function$
declare pid uuid := _pair(p_token); g game; w jsonb;
begin
  select * into g from game where id = 1;
  if g.round not in (2, 4) or g.drawer_pair is distinct from pid or g.phase not in ('play','reveal') then return null; end if;
  if g.round = 2 then
    select solution -> 'song' into w from items where round = 2 and idx = g.item and kind = 'hum';
  else
    select solution -> 'word' into w from items where round = 4 and idx = g.item;
  end if;
  return w;
end $function$;

create or replace function public.submit_answer(p_token uuid, p_payload jsonb)
 returns jsonb language plpgsql security definer set search_path to 'scoped', 'public', 'private'
as $function$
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
  elsif g.round = 2 then
    if not exists (select 1 from items where round = 2 and idx = g.item and kind = 'hum') then
      return jsonb_build_object('ok', false, 'reason', 'closed');
    end if;
    if pid = g.drawer_pair then return jsonb_build_object('ok', false, 'reason', 'drawer'); end if;
    insert into answers(pair_id, round, idx, payload) values (pid, 2, g.item, jsonb_build_object(
      'title', left(trim(coalesce(p_payload->>'title', '')), 60),
      'artist', left(trim(coalesce(p_payload->>'artist', '')), 60),
      'year', left(trim(coalesce(p_payload->>'year', '')), 4)))
    on conflict (pair_id, round, idx) do update
      set payload = excluded.payload || case when answers.payload ? 'host' then jsonb_build_object('host', answers.payload->'host') else '{}'::jsonb end,
          updated_at = now();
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
      bet := case when total < 100 then total else greatest(100, least(bet, total)) end;
      if not exists (select 1 from answers where pair_id = pid and round = 6 and idx = 0 and payload ? 'horse') then
        return jsonb_build_object('ok', false, 'reason', 'nohorse');
      end if;
      update answers set payload = payload || jsonb_build_object('bet', bet), updated_at = now() where pair_id = pid and round = 6 and idx = 0;
    else
      return jsonb_build_object('ok', false, 'reason', 'closed');
    end if;
  elsif g.round = 7 then
    if g.step = 0 then
      total := greatest(_score(pid), 0);
      -- Under 100 points nobody bets (each right answer gives 200); otherwise from 100 up to everything.
      bet := case when total < 100 then 0 else greatest(100, least(coalesce((p_payload->>'bet')::int, 100), total)) end;
      insert into answers(pair_id, round, idx, payload) values (pid, 7, g.item, jsonb_build_object('bet', bet))
      on conflict (pair_id, round, idx) do update set payload = answers.payload || jsonb_build_object('bet', bet), updated_at = now();
    elsif g.step = 1 then
      insert into answers(pair_id, round, idx, payload) values (pid, 7, g.item, jsonb_build_object('text', left(trim(p_payload->>'text'), 60)))
      on conflict (pair_id, round, idx) do update set payload = answers.payload || jsonb_build_object('text', left(trim(p_payload->>'text'), 60)), updated_at = now();
    else
      return jsonb_build_object('ok', false, 'reason', 'closed');
    end if;
  else
    return jsonb_build_object('ok', false, 'reason', 'closed');
  end if;
  return jsonb_build_object('ok', true);
end $function$;
