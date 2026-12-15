-- Carrera de Familion: hasta 2 jugadores por caballo (hay 6 caballos y hasta 12 jugadores).
-- Cambia una sola comprobación de submit_answer y deja el resto de la función como está.
-- Si la línea no aparece (la función ya cambió), falla y no toca nada.
-- Para deshacerlo, cambia el reemplazo al revés.
do $$
declare
  d text := pg_get_functiondef('public.submit_answer(uuid,jsonb)'::regprocedure);
  old text := 'if exists (select 1 from answers where round = 6 and idx = 0 and pair_id <> pid and (payload->>''horse'')::int = h) then';
  new text := 'if (select count(*) from answers where round = 6 and idx = 0 and pair_id <> pid and (payload->>''horse'')::int = h) >= 2 then';
begin
  if position(old in d) = 0 then
    raise exception 'submit_answer no tiene la comprobación esperada: no se cambia nada';
  end if;
  execute replace(d, old, new);
end $$;
