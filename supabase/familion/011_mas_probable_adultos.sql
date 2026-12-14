-- Familion +18: la ronda 3 («¿Quién es más probable…?») pasa a preguntas explícitas.
-- Ninguna empareja a dos personas de la mesa entre sí, porque en Familion la mesa puede ser familia.
update public.items i
set prompt = jsonb_build_object('es', v.q)
from (values
 (6, '¿Quién es más probable que haya follado en un sitio público?'),
 (7, '¿Quién es más probable que haya hecho un trío?'),
 (8, '¿Quién es más probable que haya grabado un vídeo porno casero?'),
 (9, '¿Quién es más probable que tenga un vibrador en la mesita de noche?'),
 (10, '¿Quién es más probable que haya probado el sexo anal?'),
 (11, '¿Quién es más probable que haya fingido un orgasmo?'),
 (13, '¿Quién es más probable que haya mandado nudes esta misma semana?')
) as v(idx, q)
where i.room = 'BANK' and i.round = 3 and i.meta->>'level' = 'adultos' and i.idx = v.idx;
