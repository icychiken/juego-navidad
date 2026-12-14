-- Familion: 10 preguntas nuevas de cultura general (ronda 1) para la prueba pública.
-- Las anteriores ya salieron en la prueba con amigos. Solo afecta a las salas que se creen a partir de ahora.
update public.items i
set prompt = v.prompt, options = v.options, solution = v.solution, meta = '{}'::jsonb
from (values
 (0, '{"es":"¿Cuál es el animal terrestre más rápido?"}'::jsonb, '[{"es":"León"},{"es":"Guepardo"},{"es":"Gacela"},{"es":"Caballo"}]'::jsonb, '{"index":1}'::jsonb),
 (1, '{"es":"¿Cuál es el océano más grande del mundo?"}'::jsonb, '[{"es":"Atlántico"},{"es":"Índico"},{"es":"Ártico"},{"es":"Pacífico"}]'::jsonb, '{"index":3}'::jsonb),
 (2, '{"es":"¿Quién escribió «Don Quijote de la Mancha»?"}'::jsonb, '[{"es":"Miguel de Cervantes"},{"es":"Lope de Vega"},{"es":"Calderón de la Barca"},{"es":"Francisco de Quevedo"}]'::jsonb, '{"index":0}'::jsonb),
 (3, '{"es":"¿Cuál es el pico más alto de España?"}'::jsonb, '[{"es":"Aneto"},{"es":"Mulhacén"},{"es":"Teide"},{"es":"Veleta"}]'::jsonb, '{"index":2}'::jsonb),
 (4, '{"es":"¿En qué año llegó Cristóbal Colón a América?"}'::jsonb, '[{"es":"1478"},{"es":"1492"},{"es":"1502"},{"es":"1512"}]'::jsonb, '{"index":1}'::jsonb),
 (5, '{"es":"¿Quién fue la primera persona en ganar dos premios Nobel?"}'::jsonb, '[{"es":"Albert Einstein"},{"es":"Alexander Fleming"},{"es":"Charles Darwin"},{"es":"Marie Curie"}]'::jsonb, '{"index":3}'::jsonb),
 (6, '{"es":"¿Qué vitamina fabrica nuestro cuerpo cuando nos da el sol?"}'::jsonb, '[{"es":"Vitamina A"},{"es":"Vitamina C"},{"es":"Vitamina D"},{"es":"Vitamina K"}]'::jsonb, '{"index":2}'::jsonb),
 (7, '{"es":"¿Cuál es la moneda de Japón?"}'::jsonb, '[{"es":"El yen"},{"es":"El yuan"},{"es":"El won"},{"es":"La rupia"}]'::jsonb, '{"index":0}'::jsonb),
 (8, '{"es":"¿Qué civilización construyó Machu Picchu?"}'::jsonb, '[{"es":"Los incas"},{"es":"Los mayas"},{"es":"Los aztecas"},{"es":"Los olmecas"}]'::jsonb, '{"index":0}'::jsonb),
 (9, '{"es":"¿Cuántas patas tiene una araña?"}'::jsonb, '[{"es":"6"},{"es":"8"},{"es":"10"},{"es":"12"}]'::jsonb, '{"index":1}'::jsonb)
) as v(idx, prompt, options, solution)
where i.room = 'BANK' and i.round = 1 and i.kind = 'choice' and i.idx = v.idx;
