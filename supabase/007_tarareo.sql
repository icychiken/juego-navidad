-- Juego familiar: la ronda 2 pasa de «Minuto para ganar» a «Tararea y adivina» (como Familion, pero en parejas).
-- 45 canciones: 20 de niños y familia (2010–2020), 20 inglesas de los 80 y 5 españolas de los 80.
-- Cada pareja tararea una vez, así que en una partida salen tantas como parejas, por orden de idx.
-- Los 3 retos antiguos (pirámide de vasos con globo, pies de elfo, sacude la caja) se quitan.

delete from public.items where round = 2;
insert into public.items(round, idx, kind, prompt, options, solution, meta) values
(2,0,'hum','{}'::jsonb,null,'{"song": {"title": "Baby Shark", "artist": "Pinkfong", "year": 2016}, "accept_title": ["tiburón bebé", "tiburon bebe", "bebe tiburon"], "accept_artist": []}'::jsonb,'{}'::jsonb),
(2,1,'hum','{}'::jsonb,null,'{"song": {"title": "Footloose", "artist": "Kenny Loggins", "year": 1984}, "accept_title": [], "accept_artist": ["kenny"]}'::jsonb,'{}'::jsonb),
(2,2,'hum','{}'::jsonb,null,'{"song": {"title": "How Far I''ll Go", "artist": "Auliʻi Cravalho", "year": 2016}, "accept_title": ["qué hay más allá", "que hay mas alla", "how far ill go"], "accept_artist": ["auli i cravalho", "aulii cravalho", "vaiana", "moana"]}'::jsonb,'{}'::jsonb),
(2,3,'hum','{}'::jsonb,null,'{"song": {"title": "La puerta de Alcalá", "artist": "Ana Belén y Víctor Manuel", "year": 1986}, "accept_title": [], "accept_artist": ["ana belen", "victor manuel"]}'::jsonb,'{}'::jsonb),
(2,4,'hum','{}'::jsonb,null,'{"song": {"title": "Don''t Stop Believin''", "artist": "Journey", "year": 1981}, "accept_title": ["dont stop believing", "don''t stop believing"], "accept_artist": []}'::jsonb,'{}'::jsonb),
(2,5,'hum','{}'::jsonb,null,'{"song": {"title": "Let It Go", "artist": "Idina Menzel", "year": 2013}, "accept_title": ["suéltalo", "sueltalo", "libre soy", "frozen"], "accept_artist": ["idina"]}'::jsonb,'{}'::jsonb),
(2,6,'hum','{}'::jsonb,null,'{"song": {"title": "Last Christmas", "artist": "Wham!", "year": 1984}, "accept_title": [], "accept_artist": ["wham", "george michael"]}'::jsonb,'{}'::jsonb),
(2,7,'hum','{}'::jsonb,null,'{"song": {"title": "Into the Unknown", "artist": "Idina Menzel", "year": 2019}, "accept_title": ["mucho más allá", "mucho mas alla"], "accept_artist": ["idina"]}'::jsonb,'{}'::jsonb),
(2,8,'hum','{}'::jsonb,null,'{"song": {"title": "Hijo de la luna", "artist": "Mecano", "year": 1986}, "accept_title": [], "accept_artist": []}'::jsonb,'{}'::jsonb),
(2,9,'hum','{}'::jsonb,null,'{"song": {"title": "Livin'' on a Prayer", "artist": "Bon Jovi", "year": 1986}, "accept_title": ["living on a prayer"], "accept_artist": []}'::jsonb,'{}'::jsonb),
(2,10,'hum','{}'::jsonb,null,'{"song": {"title": "Firework", "artist": "Katy Perry", "year": 2010}, "accept_title": [], "accept_artist": ["katy"]}'::jsonb,'{}'::jsonb),
(2,11,'hum','{}'::jsonb,null,'{"song": {"title": "I Wanna Dance with Somebody", "artist": "Whitney Houston", "year": 1987}, "accept_title": ["i wanna dance with somebody who loves me", "i want to dance with somebody"], "accept_artist": ["whitney"]}'::jsonb,'{}'::jsonb),
(2,12,'hum','{}'::jsonb,null,'{"song": {"title": "Don''t You (Forget About Me)", "artist": "Simple Minds", "year": 1985}, "accept_title": ["dont you", "forget about me", "don''t you forget about me"], "accept_artist": []}'::jsonb,'{}'::jsonb),
(2,13,'hum','{}'::jsonb,null,'{"song": {"title": "Walk Like an Egyptian", "artist": "The Bangles", "year": 1986}, "accept_title": [], "accept_artist": ["bangles"]}'::jsonb,'{}'::jsonb),
(2,14,'hum','{}'::jsonb,null,'{"song": {"title": "Wake Me Up Before You Go-Go", "artist": "Wham!", "year": 1984}, "accept_title": ["wake me up", "wake me up before you go go"], "accept_artist": ["wham", "george michael"]}'::jsonb,'{}'::jsonb),
(2,15,'hum','{}'::jsonb,null,'{"song": {"title": "Dance Monkey", "artist": "Tones and I", "year": 2019}, "accept_title": [], "accept_artist": ["tones & i", "tones"]}'::jsonb,'{}'::jsonb),
(2,16,'hum','{}'::jsonb,null,'{"song": {"title": "Waka Waka (Esto es África)", "artist": "Shakira", "year": 2010}, "accept_title": ["waka waka", "esto es africa"], "accept_artist": []}'::jsonb,'{}'::jsonb),
(2,17,'hum','{}'::jsonb,null,'{"song": {"title": "Shake It Off", "artist": "Taylor Swift", "year": 2014}, "accept_title": [], "accept_artist": ["taylor"]}'::jsonb,'{}'::jsonb),
(2,18,'hum','{}'::jsonb,null,'{"song": {"title": "Sweet Dreams (Are Made of This)", "artist": "Eurythmics", "year": 1983}, "accept_title": ["sweet dreams"], "accept_artist": ["annie lennox"]}'::jsonb,'{}'::jsonb),
(2,19,'hum','{}'::jsonb,null,'{"song": {"title": "Bailando", "artist": "Alaska y los Pegamoides", "year": 1982}, "accept_title": [], "accept_artist": ["alaska", "los pegamoides", "pegamoides"]}'::jsonb,'{}'::jsonb),
(2,20,'hum','{}'::jsonb,null,'{"song": {"title": "Every Breath You Take", "artist": "The Police", "year": 1983}, "accept_title": [], "accept_artist": ["police", "sting"]}'::jsonb,'{}'::jsonb),
(2,21,'hum','{}'::jsonb,null,'{"song": {"title": "Gangnam Style", "artist": "PSY", "year": 2012}, "accept_title": ["oppa gangnam style"], "accept_artist": []}'::jsonb,'{}'::jsonb),
(2,22,'hum','{}'::jsonb,null,'{"song": {"title": "La chica de ayer", "artist": "Nacha Pop", "year": 1980}, "accept_title": [], "accept_artist": ["antonio vega"]}'::jsonb,'{}'::jsonb),
(2,23,'hum','{}'::jsonb,null,'{"song": {"title": "Another One Bites the Dust", "artist": "Queen", "year": 1980}, "accept_title": [], "accept_artist": []}'::jsonb,'{}'::jsonb),
(2,24,'hum','{}'::jsonb,null,'{"song": {"title": "Happy", "artist": "Pharrell Williams", "year": 2013}, "accept_title": [], "accept_artist": ["pharrell"]}'::jsonb,'{}'::jsonb),
(2,25,'hum','{}'::jsonb,null,'{"song": {"title": "Moves Like Jagger", "artist": "Maroon 5 y Christina Aguilera", "year": 2011}, "accept_title": [], "accept_artist": ["maroon 5", "maroon five", "christina aguilera"]}'::jsonb,'{}'::jsonb),
(2,26,'hum','{}'::jsonb,null,'{"song": {"title": "Roar", "artist": "Katy Perry", "year": 2013}, "accept_title": [], "accept_artist": ["katy"]}'::jsonb,'{}'::jsonb),
(2,27,'hum','{}'::jsonb,null,'{"song": {"title": "Devuélveme a mi chica", "artist": "Hombres G", "year": 1985}, "accept_title": ["sufre mamón", "sufre mamon"], "accept_artist": ["los hombres g"]}'::jsonb,'{}'::jsonb),
(2,28,'hum','{}'::jsonb,null,'{"song": {"title": "Eye of the Tiger", "artist": "Survivor", "year": 1982}, "accept_title": ["rocky"], "accept_artist": []}'::jsonb,'{}'::jsonb),
(2,29,'hum','{}'::jsonb,null,'{"song": {"title": "Take On Me", "artist": "a-ha", "year": 1985}, "accept_title": [], "accept_artist": ["aha"]}'::jsonb,'{}'::jsonb),
(2,30,'hum','{}'::jsonb,null,'{"song": {"title": "Despacito", "artist": "Luis Fonsi y Daddy Yankee", "year": 2017}, "accept_title": [], "accept_artist": ["luis fonsi", "fonsi", "daddy yankee"]}'::jsonb,'{}'::jsonb),
(2,31,'hum','{}'::jsonb,null,'{"song": {"title": "Karma Chameleon", "artist": "Culture Club", "year": 1983}, "accept_title": [], "accept_artist": ["boy george"]}'::jsonb,'{}'::jsonb),
(2,32,'hum','{}'::jsonb,null,'{"song": {"title": "Billie Jean", "artist": "Michael Jackson", "year": 1983}, "accept_title": [], "accept_artist": ["michael", "mj"]}'::jsonb,'{}'::jsonb),
(2,33,'hum','{}'::jsonb,null,'{"song": {"title": "Girls Just Want to Have Fun", "artist": "Cyndi Lauper", "year": 1983}, "accept_title": ["girls just wanna have fun"], "accept_artist": ["cyndi", "cindy lauper"]}'::jsonb,'{}'::jsonb),
(2,34,'hum','{}'::jsonb,null,'{"song": {"title": "Timber", "artist": "Pitbull y Kesha", "year": 2013}, "accept_title": [], "accept_artist": ["pitbull", "kesha", "ke$ha"]}'::jsonb,'{}'::jsonb),
(2,35,'hum','{}'::jsonb,null,'{"song": {"title": "Can''t Stop the Feeling!", "artist": "Justin Timberlake", "year": 2016}, "accept_title": ["cant stop the feeling"], "accept_artist": ["timberlake"]}'::jsonb,'{}'::jsonb),
(2,36,'hum','{}'::jsonb,null,'{"song": {"title": "Uptown Funk", "artist": "Mark Ronson y Bruno Mars", "year": 2014}, "accept_title": [], "accept_artist": ["bruno mars", "mark ronson"]}'::jsonb,'{}'::jsonb),
(2,37,'hum','{}'::jsonb,null,'{"song": {"title": "Remember Me", "artist": "Coco (Disney · Pixar)", "year": 2017}, "accept_title": ["recuérdame", "recuerdame"], "accept_artist": ["coco", "miguel", "anthony gonzalez"]}'::jsonb,'{}'::jsonb),
(2,38,'hum','{}'::jsonb,null,'{"song": {"title": "Africa", "artist": "Toto", "year": 1982}, "accept_title": [], "accept_artist": []}'::jsonb,'{}'::jsonb),
(2,39,'hum','{}'::jsonb,null,'{"song": {"title": "Bailando", "artist": "Enrique Iglesias", "year": 2014}, "accept_title": [], "accept_artist": ["enrique"]}'::jsonb,'{}'::jsonb),
(2,40,'hum','{}'::jsonb,null,'{"song": {"title": "Total Eclipse of the Heart", "artist": "Bonnie Tyler", "year": 1983}, "accept_title": ["turn around"], "accept_artist": ["bonnie"]}'::jsonb,'{}'::jsonb),
(2,41,'hum','{}'::jsonb,null,'{"song": {"title": "Like a Prayer", "artist": "Madonna", "year": 1989}, "accept_title": [], "accept_artist": []}'::jsonb,'{}'::jsonb),
(2,42,'hum','{}'::jsonb,null,'{"song": {"title": "Try Everything", "artist": "Shakira", "year": 2016}, "accept_title": ["zootropolis", "zootopia"], "accept_artist": []}'::jsonb,'{}'::jsonb),
(2,43,'hum','{}'::jsonb,null,'{"song": {"title": "Never Gonna Give You Up", "artist": "Rick Astley", "year": 1987}, "accept_title": [], "accept_artist": ["rick"]}'::jsonb,'{}'::jsonb),
(2,44,'hum','{}'::jsonb,null,'{"song": {"title": "Just the Way You Are", "artist": "Bruno Mars", "year": 2010}, "accept_title": [], "accept_artist": ["bruno"]}'::jsonb,'{}'::jsonb);


create or replace function public.my_secret_word(p_token uuid)
 returns jsonb language plpgsql stable security definer set search_path to 'public', 'private'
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
 returns jsonb language plpgsql security definer set search_path to 'public', 'private'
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

  elsif g.round = 6 then
    if g.step = 0 then
      h := (p_payload->>'horse')::int;
      if h is null or h < 0 or h > 5 then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
      perform pg_advisory_xact_lock(6006);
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
      update answers set payload = payload || jsonb_build_object('bet', bet), updated_at = now()
      where pair_id = pid and round = 6 and idx = 0;
    else
      return jsonb_build_object('ok', false, 'reason', 'closed');
    end if;

  elsif g.round = 7 then
    if g.step = 0 then
      total := _score(pid);
      bet := greatest(0, least(coalesce((p_payload->>'bet')::int, 0), 300, greatest(total, 0)));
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
end $function$;
