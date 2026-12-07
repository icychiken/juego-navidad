-- Familion, ronda 3 al momento: cada persona vota una opción desde su móvil (sin equipo ni nombre),
-- luego los equipos adivinan cuál ha votado más gente.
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
  opt := it.options -> p_choice;
  if opt is null then return jsonb_build_object('ok', false, 'reason', 'choice'); end if;
  insert into survey_responses(respondent, idx, name, answer, epoch)
  values (p_respondent, g.item, '·', opt->>'es', g.survey_epoch)
  on conflict (room, respondent, idx) do update set answer = excluded.answer, epoch = excluded.epoch, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.cast_table_vote(uuid, int) to anon, authenticated;

-- Banco: preguntas con 4 opciones (meta.vote = votación en el momento).
update public.items set prompt = jsonb_build_object('es', v.es, 'en', v.en), options = v.opts::jsonb, meta = '{"vote": true}'::jsonb
from (values
  (0, '¿Qué es lo mejor de la cena de Navidad?', 'What is the best part of Christmas dinner?',
      '[{"es":"El marisco","en":"Seafood"},{"es":"El pavo o el asado","en":"The roast"},{"es":"Los turrones y dulces","en":"Nougat and sweets"},{"es":"La sobremesa","en":"Chatting after the meal"}]'),
  (1, '¿Qué pasa siempre en Navidad cuando nos juntamos?', 'What always happens when we get together at Christmas?',
      '[{"es":"Alguien llega tarde","en":"Someone arrives late"},{"es":"Se come demasiado","en":"We eat too much"},{"es":"Se discute por una tontería","en":"An argument about nothing"},{"es":"Alguien se duerme en el sofá","en":"Someone falls asleep on the sofa"}]'),
  (2, '¿Qué regalo es el más típico entre nosotros?', 'What is the most typical present among us?',
      '[{"es":"Calcetines o pijama","en":"Socks or pyjamas"},{"es":"Colonia","en":"Perfume"},{"es":"Un libro","en":"A book"},{"es":"Dinero o tarjeta regalo","en":"Money or a gift card"}]'),
  (3, '¿Qué es lo peor de las fiestas?', 'What is the worst part of the holidays?',
      '[{"es":"Recoger y fregar","en":"Clearing up"},{"es":"Los kilos de más","en":"The extra kilos"},{"es":"La cuesta de enero","en":"Being broke in January"},{"es":"Villancicos en bucle","en":"Carols on repeat"}]'),
  (4, '¿Qué canción no puede faltar en una fiesta de Navidad?', 'Which song is a must at a Christmas party?',
      '[{"es":"All I Want for Christmas Is You"},{"es":"Last Christmas"},{"es":"Campana sobre campana"},{"es":"Los peces en el río"}]')
) as v(idx, es, en, opts)
where items.room = 'BANK' and items.round = 3 and items.idx = v.idx;
