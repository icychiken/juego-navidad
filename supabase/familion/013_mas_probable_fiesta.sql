-- Familion +18: parte de las preguntas sexuales de la ronda 3 pasa a preguntas de fiesta.
-- Solo cambia el banco: las salas ya creadas conservan la copia que hicieron al crearse.
update public.items
set prompt = '{"es": "¿Quién es más probable que haya vomitado en un coche ajeno en movimiento?", "en": "Who is most likely to have thrown up in someone else’s moving car?"}'::jsonb
where room = 'BANK' and round = 3 and idx = 10 and meta->>'level' = 'adultos'
  and prompt->>'es' = '¿Quién es más probable que haya probado el sexo anal?';
