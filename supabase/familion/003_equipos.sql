-- Familion: cada grupo crea su propio equipo desde el móvil (no hay parejas preparadas por el presentador).
create or replace function public.create_pair(p_members text) returns jsonb
language plpgsql volatile security definer set search_path = scoped, public, private as $$
declare r text := private._room(); pid uuid; s public.pair_secrets; n int;
begin
  if r is null or r = '' or r = 'BANK' or not exists (select 1 from public.rooms where code = r) then
    raise exception 'sala desconocida' using errcode = 'P0001';
  end if;
  perform _enter(r);
  if coalesce(trim(p_members), '') = '' then raise exception 'faltan nombres' using errcode = 'P0001'; end if;
  select count(*) into n from pairs;
  if n >= 12 then raise exception 'sala llena' using errcode = 'P0001'; end if;
  insert into pairs(members, slot, joined)
  values (left(trim(p_members), 40), coalesce((select max(slot) from pairs), -1) + 1, true)
  returning id into pid;
  select * into s from public.pair_secrets where pair_id = pid;
  update public.rooms set last_active = now() where code = r;
  return jsonb_build_object('pair', pid, 'token', s.token, 'code', s.join_code);
end $$;
grant execute on function public.create_pair(text) to anon, authenticated;

-- Preguntas de la encuesta que valen para familia o amigos.
update public.items set prompt = jsonb_build_object('es', v.es, 'en', v.en)
from (values
  (1, '¿Qué pasa siempre en Navidad cuando nos juntamos?', 'What always happens at Christmas when we get together?'),
  (2, '¿Qué regalo es el más típico entre nosotros?', 'What is the most typical present among us?'),
  (3, '¿Quién se duerme primero después de una comilona?', 'Who falls asleep first after a big meal?'),
  (4, '¿Qué canción no puede faltar en una fiesta de Navidad?', 'Which song is a must at a Christmas party?')
) as v(idx, es, en)
where items.room = 'BANK' and items.round = 3 and items.idx = v.idx;
