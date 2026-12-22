-- Familion +18: tres preguntas sexuales de la ronda 3 pasan a preguntas de fiesta.
-- Solo cambia el banco: las salas ya creadas conservan la copia que hicieron al crearse.
update public.items i
set prompt = jsonb_build_object('es', v.es, 'en', v.en)
from (values
 (7, '¿Quién es más probable que haya hecho un trío?', '¿Quién es más probable que haya potado y haya seguido bebiendo como si nada?', 'Who is most likely to have thrown up and carried on drinking as if nothing had happened?'),
 (10, '¿Quién es más probable que haya probado el sexo anal?', '¿Quién es más probable que haya vomitado en un coche ajeno en movimiento?', 'Who is most likely to have thrown up in someone else’s moving car?'),
 (11, '¿Quién es más probable que haya fingido un orgasmo?', '¿Quién es más probable que vuelva a casa con un solo zapato sin darse cuenta?', 'Who is most likely to come home wearing only one shoe without noticing?')
) as v(idx, old, es, en)
where i.room = 'BANK' and i.round = 3 and i.meta->>'level' = 'adultos' and i.idx = v.idx and i.prompt->>'es' = v.old;
