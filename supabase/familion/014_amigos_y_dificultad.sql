-- Familion: modo Amigos (sin Navidad) y cuatro niveles de dificultad, elegidos al crear la sala.
--   * game.mode: 'familia' | 'amigos'. Decide el aspecto y las preguntas de las rondas 3 y 5.
--   * game.difficulty: 'facil' | 'intermedio' | 'dificil' | 'extremo'. Decide las rondas 1 y 7.
--   * El +18 (p_level = 'adultos') es un extra de Amigos: solo cambia la ronda 3.
--   * El tarareo tiene una sola lista, más fácil, para todos los niveles.
-- En el banco, meta.difficulty marca las rondas 1 y 7 (sin marca = fácil) y meta.level las rondas 3 y 5
-- (sin marca = familia). Las salas ya creadas no cambian. Se puede ejecutar más de una vez.
begin;

alter table public.game add column if not exists mode text not null default 'familia' check (mode in ('familia', 'amigos'));
alter table public.game add column if not exists difficulty text not null default 'facil' check (difficulty in ('facil', 'intermedio', 'dificil', 'extremo'));
-- La vista se amplía: host_set_game devuelve la fila entera y el panel la reparte a todas las pantallas.
create or replace view scoped.game as select * from public.game where room = private._room();

-- p_level se mantiene primero y con su valor por defecto: las páginas abiertas con la versión anterior siguen creando salas.
drop function if exists public.create_room(text);
create or replace function public.create_room(p_level text default 'familia', p_mode text default 'familia', p_difficulty text default 'facil') returns jsonb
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
  insert into items(room, round, idx, kind, prompt, options, solution, meta)
    select c, round, (row_number() over (partition by round order by idx) - 1)::int, kind, prompt, options, solution, meta
    from items
    where room = 'BANK' and case
      when round in (1, 7) then coalesce(meta->>'difficulty', 'facil') = df
      when round = 3 then coalesce(meta->>'level', 'familia') = lv
      when round = 5 then coalesce(meta->>'level', 'familia') = md
      else true end;
  return jsonb_build_object('code', c, 'key', c || ':' || s, 'level', lv, 'mode', md, 'difficulty', df);
end $$;
grant execute on function public.create_room(text, text, text) to anon, authenticated;

insert into public.items(room, round, idx, kind, prompt, options, solution, meta) values
('BANK',1,100,'choice','{"es": "¿Cuál es la capital de Australia?", "en": "What is the capital of Australia?"}'::jsonb,'[{"es": "Sídney", "en": "Sydney"}, {"es": "Melbourne"}, {"es": "Canberra"}, {"es": "Perth"}]'::jsonb,'{"index": 2}'::jsonb,'{"difficulty": "intermedio"}'::jsonb),
('BANK',1,101,'choice','{"es": "¿Cuál es el planeta más caliente del sistema solar?", "en": "Which is the hottest planet in the solar system?"}'::jsonb,'[{"es": "Mercurio", "en": "Mercury"}, {"es": "Venus"}, {"es": "Marte", "en": "Mars"}, {"es": "Júpiter", "en": "Jupiter"}]'::jsonb,'{"index": 1}'::jsonb,'{"difficulty": "intermedio"}'::jsonb),
('BANK',1,102,'choice','{"es": "¿Quién pintó «El jardín de las delicias»?", "en": "Who painted “The Garden of Earthly Delights”?"}'::jsonb,'[{"es": "Velázquez"}, {"es": "Goya"}, {"es": "El Bosco", "en": "Hieronymus Bosch"}, {"es": "El Greco"}]'::jsonb,'{"index": 2}'::jsonb,'{"difficulty": "intermedio"}'::jsonb),
('BANK',1,103,'choice','{"es": "¿Cuántos huesos tiene una persona adulta?", "en": "How many bones does an adult have?"}'::jsonb,'[{"es": "186"}, {"es": "206"}, {"es": "226"}, {"es": "246"}]'::jsonb,'{"index": 1}'::jsonb,'{"difficulty": "intermedio"}'::jsonb),
('BANK',1,104,'choice','{"es": "¿Cuántos kilómetros tiene un maratón, redondeando?", "en": "How many kilometres is a marathon, rounded?"}'::jsonb,'[{"es": "38"}, {"es": "40"}, {"es": "42"}, {"es": "45"}]'::jsonb,'{"index": 2}'::jsonb,'{"difficulty": "intermedio"}'::jsonb),
('BANK',1,105,'choice','{"es": "¿Cuál es el río más largo de la península ibérica?", "en": "What is the longest river in the Iberian Peninsula?"}'::jsonb,'[{"es": "Ebro"}, {"es": "Tajo", "en": "Tagus"}, {"es": "Duero", "en": "Douro"}, {"es": "Guadalquivir"}]'::jsonb,'{"index": 1}'::jsonb,'{"difficulty": "intermedio"}'::jsonb),
('BANK',1,106,'choice','{"es": "¿Qué metal es líquido a temperatura ambiente?", "en": "Which metal is liquid at room temperature?"}'::jsonb,'[{"es": "Plomo", "en": "Lead"}, {"es": "Estaño", "en": "Tin"}, {"es": "Mercurio", "en": "Mercury"}, {"es": "Aluminio", "en": "Aluminium"}]'::jsonb,'{"index": 2}'::jsonb,'{"difficulty": "intermedio"}'::jsonb),
('BANK',1,107,'choice','{"es": "¿Quién escribió «Cien años de soledad»?", "en": "Who wrote “One Hundred Years of Solitude”?"}'::jsonb,'[{"es": "Gabriel García Márquez"}, {"es": "Mario Vargas Llosa"}, {"es": "Julio Cortázar"}, {"es": "Jorge Luis Borges"}]'::jsonb,'{"index": 0}'::jsonb,'{"difficulty": "intermedio"}'::jsonb),
('BANK',1,108,'choice','{"es": "¿De qué ciudad eran los Beatles?", "en": "Which city were the Beatles from?"}'::jsonb,'[{"es": "Londres", "en": "London"}, {"es": "Mánchester", "en": "Manchester"}, {"es": "Liverpool"}, {"es": "Birmingham"}]'::jsonb,'{"index": 2}'::jsonb,'{"difficulty": "intermedio"}'::jsonb),
('BANK',1,109,'choice','{"es": "¿Qué órgano produce la insulina?", "en": "Which organ makes insulin?"}'::jsonb,'[{"es": "El hígado", "en": "The liver"}, {"es": "El riñón", "en": "The kidney"}, {"es": "El estómago", "en": "The stomach"}, {"es": "El páncreas", "en": "The pancreas"}]'::jsonb,'{"index": 3}'::jsonb,'{"difficulty": "intermedio"}'::jsonb),
('BANK',1,200,'choice','{"es": "¿Cuál es la capital de Kazajistán?", "en": "What is the capital of Kazakhstan?"}'::jsonb,'[{"es": "Almaty"}, {"es": "Astaná", "en": "Astana"}, {"es": "Taskent", "en": "Tashkent"}, {"es": "Biskek", "en": "Bishkek"}]'::jsonb,'{"index": 1}'::jsonb,'{"difficulty": "dificil"}'::jsonb),
('BANK',1,201,'choice','{"es": "¿Qué país tiene más husos horarios, contando sus territorios de ultramar?", "en": "Which country has the most time zones, counting its overseas territories?"}'::jsonb,'[{"es": "Rusia", "en": "Russia"}, {"es": "Estados Unidos", "en": "United States"}, {"es": "Francia", "en": "France"}, {"es": "Reino Unido", "en": "United Kingdom"}]'::jsonb,'{"index": 2}'::jsonb,'{"difficulty": "dificil"}'::jsonb),
('BANK',1,202,'choice','{"es": "¿Quién compuso la ópera «La flauta mágica»?", "en": "Who composed the opera “The Magic Flute”?"}'::jsonb,'[{"es": "Verdi"}, {"es": "Mozart"}, {"es": "Rossini"}, {"es": "Wagner"}]'::jsonb,'{"index": 1}'::jsonb,'{"difficulty": "dificil"}'::jsonb),
('BANK',1,203,'choice','{"es": "¿Qué batalla de 1815 acabó con Napoleón?", "en": "Which battle of 1815 finished off Napoleon?"}'::jsonb,'[{"es": "Austerlitz"}, {"es": "Trafalgar"}, {"es": "Leipzig"}, {"es": "Waterloo"}]'::jsonb,'{"index": 3}'::jsonb,'{"difficulty": "dificil"}'::jsonb),
('BANK',1,204,'choice','{"es": "¿Cuál es el elemento más abundante del universo?", "en": "What is the most abundant element in the universe?"}'::jsonb,'[{"es": "Oxígeno", "en": "Oxygen"}, {"es": "Hidrógeno", "en": "Hydrogen"}, {"es": "Helio", "en": "Helium"}, {"es": "Carbono", "en": "Carbon"}]'::jsonb,'{"index": 1}'::jsonb,'{"difficulty": "dificil"}'::jsonb),
('BANK',1,205,'choice','{"es": "¿Quién escribió «La metamorfosis»?", "en": "Who wrote “The Metamorphosis”?"}'::jsonb,'[{"es": "Albert Camus"}, {"es": "Hermann Hesse"}, {"es": "Franz Kafka"}, {"es": "Thomas Mann"}]'::jsonb,'{"index": 2}'::jsonb,'{"difficulty": "dificil"}'::jsonb),
('BANK',1,206,'choice','{"es": "¿Cuántos corazones tiene un pulpo?", "en": "How many hearts does an octopus have?"}'::jsonb,'[{"es": "1"}, {"es": "2"}, {"es": "3"}, {"es": "4"}]'::jsonb,'{"index": 2}'::jsonb,'{"difficulty": "dificil"}'::jsonb),
('BANK',1,207,'choice','{"es": "¿En qué ciudad está «La noche estrellada» de Van Gogh?", "en": "In which city is Van Gogh’s “The Starry Night”?"}'::jsonb,'[{"es": "Ámsterdam", "en": "Amsterdam"}, {"es": "París", "en": "Paris"}, {"es": "Londres", "en": "London"}, {"es": "Nueva York", "en": "New York"}]'::jsonb,'{"index": 3}'::jsonb,'{"difficulty": "dificil"}'::jsonb),
('BANK',1,208,'choice','{"es": "¿Cuál es el hueso más pequeño del cuerpo?", "en": "What is the smallest bone in the body?"}'::jsonb,'[{"es": "El yunque", "en": "The anvil"}, {"es": "El estribo", "en": "The stirrup"}, {"es": "El martillo", "en": "The hammer"}, {"es": "La rótula", "en": "The kneecap"}]'::jsonb,'{"index": 1}'::jsonb,'{"difficulty": "dificil"}'::jsonb),
('BANK',1,209,'choice','{"es": "¿Quién dirigió «Psicosis»?", "en": "Who directed “Psycho”?"}'::jsonb,'[{"es": "Alfred Hitchcock"}, {"es": "Stanley Kubrick"}, {"es": "Orson Welles"}, {"es": "Billy Wilder"}]'::jsonb,'{"index": 0}'::jsonb,'{"difficulty": "dificil"}'::jsonb),
('BANK',1,300,'choice','{"es": "¿Cuál es la capital de Burkina Faso?", "en": "What is the capital of Burkina Faso?"}'::jsonb,'[{"es": "Bamako"}, {"es": "Uagadugú", "en": "Ouagadougou"}, {"es": "Niamey"}, {"es": "Lomé"}]'::jsonb,'{"index": 1}'::jsonb,'{"difficulty": "extremo"}'::jsonb),
('BANK',1,301,'choice','{"es": "¿En qué año cayó Constantinopla?", "en": "In what year did Constantinople fall?"}'::jsonb,'[{"es": "1415"}, {"es": "1439"}, {"es": "1453"}, {"es": "1492"}]'::jsonb,'{"index": 2}'::jsonb,'{"difficulty": "extremo"}'::jsonb),
('BANK',1,302,'choice','{"es": "¿Qué elemento químico tiene el símbolo Sb?", "en": "Which chemical element has the symbol Sb?"}'::jsonb,'[{"es": "Estaño", "en": "Tin"}, {"es": "Selenio", "en": "Selenium"}, {"es": "Escandio", "en": "Scandium"}, {"es": "Antimonio", "en": "Antimony"}]'::jsonb,'{"index": 3}'::jsonb,'{"difficulty": "extremo"}'::jsonb),
('BANK',1,303,'choice','{"es": "¿Quién pintó «La balsa de la Medusa»?", "en": "Who painted “The Raft of the Medusa”?"}'::jsonb,'[{"es": "Delacroix"}, {"es": "Géricault"}, {"es": "David"}, {"es": "Ingres"}]'::jsonb,'{"index": 1}'::jsonb,'{"difficulty": "extremo"}'::jsonb),
('BANK',1,304,'choice','{"es": "¿Quién escribió la «Crítica de la razón pura»?", "en": "Who wrote the “Critique of Pure Reason”?"}'::jsonb,'[{"es": "Hegel"}, {"es": "Nietzsche"}, {"es": "Kant"}, {"es": "Schopenhauer"}]'::jsonb,'{"index": 2}'::jsonb,'{"difficulty": "extremo"}'::jsonb),
('BANK',1,305,'choice','{"es": "¿Cuál es el lago más profundo del mundo?", "en": "What is the deepest lake in the world?"}'::jsonb,'[{"es": "Tanganica", "en": "Tanganyika"}, {"es": "Baikal"}, {"es": "Superior"}, {"es": "Titicaca"}]'::jsonb,'{"index": 1}'::jsonb,'{"difficulty": "extremo"}'::jsonb),
('BANK',1,306,'choice','{"es": "¿Quién era el rey de España cuando se perdió Cuba en 1898?", "en": "Who was king of Spain when Cuba was lost in 1898?"}'::jsonb,'[{"es": "Alfonso XIII"}, {"es": "Alfonso XII"}, {"es": "Isabel II"}, {"es": "Amadeo I"}]'::jsonb,'{"index": 0}'::jsonb,'{"difficulty": "extremo"}'::jsonb),
('BANK',1,307,'choice','{"es": "¿Qué planeta gira tumbado, con el eje inclinado unos 98 grados?", "en": "Which planet spins on its side, tilted about 98 degrees?"}'::jsonb,'[{"es": "Neptuno", "en": "Neptune"}, {"es": "Saturno", "en": "Saturn"}, {"es": "Urano", "en": "Uranus"}, {"es": "Marte", "en": "Mars"}]'::jsonb,'{"index": 2}'::jsonb,'{"difficulty": "extremo"}'::jsonb),
('BANK',1,308,'choice','{"es": "¿Quién compuso «La consagración de la primavera»?", "en": "Who composed “The Rite of Spring”?"}'::jsonb,'[{"es": "Debussy"}, {"es": "Ravel"}, {"es": "Prokófiev", "en": "Prokofiev"}, {"es": "Stravinski", "en": "Stravinsky"}]'::jsonb,'{"index": 3}'::jsonb,'{"difficulty": "extremo"}'::jsonb),
('BANK',1,309,'choice','{"es": "¿Qué película ganó el primer Óscar a la mejor película?", "en": "Which film won the first Oscar for best picture?"}'::jsonb,'[{"es": "Alas", "en": "Wings"}, {"es": "Metrópolis", "en": "Metropolis"}, {"es": "El cantor de jazz", "en": "The Jazz Singer"}, {"es": "Luces de la ciudad", "en": "City Lights"}]'::jsonb,'{"index": 0}'::jsonb,'{"difficulty": "extremo"}'::jsonb),
('BANK',7,100,'final','{"category": {"es": "Cine", "en": "Film"}, "question": {"es": "¿Quién dirigió «Parque Jurásico»?", "en": "Who directed “Jurassic Park”?"}}'::jsonb,null,'{"accept": ["steven spielberg", "spielberg"], "display": {"es": "Steven Spielberg"}}'::jsonb,'{"difficulty": "intermedio"}'::jsonb),
('BANK',7,101,'final','{"category": {"es": "Geografía", "en": "Geography"}, "question": {"es": "¿Cuál es la capital de Canadá?", "en": "What is the capital of Canada?"}}'::jsonb,null,'{"accept": ["ottawa", "otawa", "otava", "ottava"], "display": {"es": "Ottawa"}}'::jsonb,'{"difficulty": "intermedio"}'::jsonb),
('BANK',7,102,'final_year','{"category": {"es": "Historia", "en": "History"}, "question": {"es": "¿En qué año pisó la Luna el ser humano por primera vez?", "en": "In what year did humans first walk on the Moon?"}}'::jsonb,null,'{"year": 1969, "accept": ["1969"], "display": {"es": "1969"}}'::jsonb,'{"difficulty": "intermedio"}'::jsonb),
('BANK',7,103,'final','{"category": {"es": "Ciencia", "en": "Science"}, "question": {"es": "¿Qué elemento químico tiene el símbolo Au?", "en": "Which chemical element has the symbol Au?"}}'::jsonb,null,'{"accept": ["oro", "el oro", "gold"], "display": {"es": "Oro", "en": "Gold"}}'::jsonb,'{"difficulty": "intermedio"}'::jsonb),
('BANK',7,104,'final','{"category": {"es": "Música", "en": "Music"}, "question": {"es": "¿Quién sacó el disco «Thriller»?", "en": "Who released the album “Thriller”?"}}'::jsonb,null,'{"accept": ["michael jackson", "jackson", "maikel jackson"], "display": {"es": "Michael Jackson"}}'::jsonb,'{"difficulty": "intermedio"}'::jsonb),
('BANK',7,105,'final_year','{"category": {"es": "Tecnología", "en": "Technology"}, "question": {"es": "¿En qué año nació YouTube?", "en": "In what year was YouTube founded?"}}'::jsonb,null,'{"year": 2005, "accept": ["2005"], "display": {"es": "2005"}}'::jsonb,'{"difficulty": "intermedio"}'::jsonb),
('BANK',7,200,'final','{"category": {"es": "Cine", "en": "Film"}, "question": {"es": "¿Qué película surcoreana ganó el Óscar a la mejor película en 2020?", "en": "Which South Korean film won the Oscar for best picture in 2020?"}}'::jsonb,null,'{"accept": ["parasitos", "parasite", "parasito"], "display": {"es": "Parásitos", "en": "Parasite"}}'::jsonb,'{"difficulty": "dificil"}'::jsonb),
('BANK',7,201,'final','{"category": {"es": "Geografía", "en": "Geography"}, "question": {"es": "¿Qué estrecho separa Asia de América?", "en": "Which strait separates Asia from America?"}}'::jsonb,null,'{"accept": ["bering", "estrecho de bering", "el estrecho de bering", "bering strait"], "display": {"es": "Bering"}}'::jsonb,'{"difficulty": "dificil"}'::jsonb),
('BANK',7,202,'final_year','{"category": {"es": "Historia", "en": "History"}, "question": {"es": "¿En qué año se hundió el Titanic?", "en": "In what year did the Titanic sink?"}}'::jsonb,null,'{"year": 1912, "accept": ["1912"], "display": {"es": "1912"}}'::jsonb,'{"difficulty": "dificil"}'::jsonb),
('BANK',7,203,'final','{"category": {"es": "Ciencia", "en": "Science"}, "question": {"es": "¿Cuál es el gas más abundante en el aire que respiramos?", "en": "What is the most abundant gas in the air we breathe?"}}'::jsonb,null,'{"accept": ["nitrogeno", "el nitrogeno", "nitrogen"], "display": {"es": "Nitrógeno", "en": "Nitrogen"}}'::jsonb,'{"difficulty": "dificil"}'::jsonb),
('BANK',7,204,'final','{"category": {"es": "Deporte", "en": "Sport"}, "question": {"es": "¿Qué país ganó el primer Mundial de fútbol, en 1930?", "en": "Which country won the first football World Cup, in 1930?"}}'::jsonb,null,'{"accept": ["uruguay"], "display": {"es": "Uruguay"}}'::jsonb,'{"difficulty": "dificil"}'::jsonb),
('BANK',7,205,'final_year','{"category": {"es": "Literatura", "en": "Literature"}, "question": {"es": "¿En qué año se publicó la primera parte del «Quijote»?", "en": "In what year was the first part of “Don Quixote” published?"}}'::jsonb,null,'{"year": 1605, "accept": ["1605"], "display": {"es": "1605"}}'::jsonb,'{"difficulty": "dificil"}'::jsonb),
('BANK',7,300,'final','{"category": {"es": "Geografía", "en": "Geography"}, "question": {"es": "¿Cuál es la capital de Mongolia?", "en": "What is the capital of Mongolia?"}}'::jsonb,null,'{"accept": ["ulan bator", "ulanbator", "ulaanbaatar", "ulan bataar"], "display": {"es": "Ulán Bator", "en": "Ulaanbaatar"}}'::jsonb,'{"difficulty": "extremo"}'::jsonb),
('BANK',7,301,'final_year','{"category": {"es": "Historia", "en": "History"}, "question": {"es": "¿En qué año se firmó la paz de Westfalia?", "en": "In what year was the Peace of Westphalia signed?"}}'::jsonb,null,'{"year": 1648, "accept": ["1648"], "display": {"es": "1648"}}'::jsonb,'{"difficulty": "extremo"}'::jsonb),
('BANK',7,302,'final','{"category": {"es": "Ciencia", "en": "Science"}, "question": {"es": "¿Quién publicó en 1869 la tabla periódica de los elementos?", "en": "Who published the periodic table of the elements in 1869?"}}'::jsonb,null,'{"accept": ["mendeleyev", "mendeleiev", "mendeleev", "mendeleyef", "mendeleief", "dmitri mendeleyev", "dmitri mendeleev"], "display": {"es": "Mendeléyev", "en": "Mendeleev"}}'::jsonb,'{"difficulty": "extremo"}'::jsonb),
('BANK',7,303,'final','{"category": {"es": "Literatura", "en": "Literature"}, "question": {"es": "¿Quién escribió «Ulises», publicada en 1922?", "en": "Who wrote “Ulysses”, published in 1922?"}}'::jsonb,null,'{"accept": ["james joyce", "joyce"], "display": {"es": "James Joyce"}}'::jsonb,'{"difficulty": "extremo"}'::jsonb),
('BANK',7,304,'final','{"category": {"es": "Cine", "en": "Film"}, "question": {"es": "¿Quién dirigió «Ciudadano Kane»?", "en": "Who directed “Citizen Kane”?"}}'::jsonb,null,'{"accept": ["orson welles", "welles", "orson wells"], "display": {"es": "Orson Welles"}}'::jsonb,'{"difficulty": "extremo"}'::jsonb),
('BANK',7,305,'final_year','{"category": {"es": "Arte", "en": "Art"}, "question": {"es": "¿En qué año pintó Picasso el «Guernica»?", "en": "In what year did Picasso paint “Guernica”?"}}'::jsonb,null,'{"year": 1937, "accept": ["1937"], "display": {"es": "1937"}}'::jsonb,'{"difficulty": "extremo"}'::jsonb),
('BANK',2,1,'hum','{}'::jsonb,null,'{"song": {"title": "Macarena", "artist": "Los del Río", "year": 1993}, "accept_title": ["la macarena"], "accept_artist": ["los del rio", "del rio"]}'::jsonb,'{}'::jsonb),
('BANK',2,3,'hum','{}'::jsonb,null,'{"song": {"title": "La Bamba", "artist": "Ritchie Valens", "year": 1958}, "accept_title": ["bamba"], "accept_artist": ["ritchie valens", "valens", "los lobos"]}'::jsonb,'{}'::jsonb),
('BANK',2,7,'hum','{}'::jsonb,null,'{"song": {"title": "We Are the Champions", "artist": "Queen", "year": 1977}, "accept_title": ["champions"], "accept_artist": ["queen"]}'::jsonb,'{}'::jsonb),
('BANK',2,9,'hum','{}'::jsonb,null,'{"song": {"title": "Mamma Mia", "artist": "ABBA", "year": 1975}, "accept_title": ["mama mia"], "accept_artist": ["abba"]}'::jsonb,'{}'::jsonb),
('BANK',2,11,'hum','{}'::jsonb,null,'{"song": {"title": "Baby Shark", "artist": "Pinkfong", "year": 2016}, "accept_title": [], "accept_artist": ["pinkfong", "pink fong"]}'::jsonb,'{}'::jsonb),
('BANK',2,12,'hum','{}'::jsonb,null,'{"song": {"title": "Vivir mi vida", "artist": "Marc Anthony", "year": 2013}, "accept_title": ["voy a reir voy a bailar"], "accept_artist": ["marc anthony", "marc antony"]}'::jsonb,'{}'::jsonb),
('BANK',2,13,'hum','{}'::jsonb,null,'{"song": {"title": "La camisa negra", "artist": "Juanes", "year": 2004}, "accept_title": ["camisa negra"], "accept_artist": ["juanes"]}'::jsonb,'{}'::jsonb),
('BANK',3,100,'survey','{"es": "¿Quién es más probable que conteste al grupo de WhatsApp tres días después?", "en": "Who is most likely to reply to the WhatsApp group three days later?"}'::jsonb,null,null,'{"vote": "people", "level": "amigos"}'::jsonb),
('BANK',3,101,'survey','{"es": "¿Quién es más probable que diga «ya estoy saliendo» y siga en la ducha?", "en": "Who is most likely to say “I’m on my way” while still in the shower?"}'::jsonb,null,null,'{"vote": "people", "level": "amigos"}'::jsonb),
('BANK',3,102,'survey','{"es": "¿Quién es más probable que vuelva con su ex?", "en": "Who is most likely to get back with their ex?"}'::jsonb,null,null,'{"vote": "people", "level": "amigos"}'::jsonb),
('BANK',3,103,'survey','{"es": "¿Quién es más probable que pierda el móvil en una fiesta?", "en": "Who is most likely to lose their phone at a party?"}'::jsonb,null,null,'{"vote": "people", "level": "amigos"}'::jsonb),
('BANK',3,104,'survey','{"es": "¿Quién es más probable que se vaya de la fiesta sin despedirse?", "en": "Who is most likely to leave the party without saying goodbye?"}'::jsonb,null,null,'{"vote": "people", "level": "amigos"}'::jsonb),
('BANK',3,105,'survey','{"es": "¿Quién es más probable que pierda el avión en un viaje de amigos?", "en": "Who is most likely to miss the plane on a trip with friends?"}'::jsonb,null,null,'{"vote": "people", "level": "amigos"}'::jsonb),
('BANK',5,100,'quip','{"es": "El peor mensaje que puedes recibir a las cuatro de la mañana", "en": "The worst message you can get at four in the morning"}'::jsonb,null,null,'{"level": "amigos"}'::jsonb),
('BANK',5,101,'quip','{"es": "La excusa más cutre para no salir esta noche", "en": "The lamest excuse for not going out tonight"}'::jsonb,null,null,'{"level": "amigos"}'::jsonb),
('BANK',5,102,'quip','{"es": "El nombre que debería tener nuestro grupo de WhatsApp", "en": "What our WhatsApp group should be called"}'::jsonb,null,null,'{"level": "amigos"}'::jsonb),
('BANK',5,103,'quip','{"es": "El título de la película sobre este grupo de amigos", "en": "The title of the film about this group of friends"}'::jsonb,null,null,'{"level": "amigos"}'::jsonb)
on conflict (room, round, idx) do update
  set kind = excluded.kind, prompt = excluded.prompt, options = excluded.options, solution = excluded.solution, meta = excluded.meta;

commit;
