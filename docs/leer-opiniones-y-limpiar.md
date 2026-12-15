# Leer las opiniones, las métricas y limpiar datos (Familion)

Se hace desde el panel de Supabase del proyecto de Familion: **SQL Editor**.
Las opiniones no se pueden leer con la clave pública: la tabla `feedback` tiene RLS sin ninguna política de lectura, así que solo las ves tú desde el panel.

## Opiniones de los jugadores

```sql
-- Las últimas opiniones, las más nuevas primero.
select created_at, liked, change, would_pay, price, notify, source
from feedback
order by created_at desc;
```

```sql
-- ¿Pagarían? Recuento por respuesta.
select coalesce(would_pay, '(sin contestar)') as pagaria, count(*)
from feedback group by 1 order by 2 desc;
```

```sql
-- Correos de quien pidió que le avisaras (notify = true). No los copies fuera de aquí.
select email, created_at from feedback where notify and email is not null order by created_at;
```

## Cómo fue la conexión en las partidas (métricas)

```sql
-- Cortes de conexión y cuánto tardaron en volver, por sala y día.
select room, date_trunc('day', at) as dia, kind, count(*), round(avg(ms)) as ms_medio, max(ms) as ms_max
from metrics
where kind in ('disconnect', 'reconnect')
group by 1, 2, 3 order by 2 desc, 1;
```

```sql
-- Retraso de los cambios de pantalla (ms) por pantalla: si la media pasa de 1000, algo va lento.
select screen, count(*), round(avg(ms)) as ms_medio, percentile_cont(0.95) within group (order by ms) as p95
from metrics where kind = 'game'
group by 1 order by 1;
```

## Limpieza

Hoy (15 de diciembre) no hace falta: hay 10 salas, 48 métricas y la base ocupa 12 MB de los 500 del plan gratis.
`create_room` ya borra las salas que llevan 30 días sin uso cada vez que alguien crea una nueva.

Para enero, si quieres dejarla limpia, primero mira y luego borra (no se puede deshacer):

```sql
-- 1. Mirar: salas sin uso desde hace más de 30 días.
select code, last_active from rooms where last_active < now() - interval '30 days';

-- 2. Borrar esas salas. Según el esquema del repo, todas las tablas de juego cuelgan de rooms con
--    "on delete cascade" y se borran con ellas; metrics no (va aparte, en el punto 4).
--    Compruébalo con la consulta 3 después.
-- delete from rooms where last_active < now() - interval '30 days';

-- 3. Comprobar que no queda nada de una sala concreta en ninguna tabla.
select 'game', count(*) from game where room = 'ABCD'
union all select 'pairs', count(*) from pairs where room = 'ABCD'
union all select 'answers', count(*) from answers where room = 'ABCD'
union all select 'score_events', count(*) from score_events where room = 'ABCD'
union all select 'items', count(*) from items where room = 'ABCD'
union all select 'votes', count(*) from votes where room = 'ABCD'
union all select 'answer_counts', count(*) from answer_counts where room = 'ABCD'
union all select 'survey_responses', count(*) from survey_responses where room = 'ABCD'
union all select 'pair_secrets', count(*) from pair_secrets where room = 'ABCD'
union all select 'metrics', count(*) from metrics where room = 'ABCD';

-- 4. Métricas de más de 60 días.
-- delete from metrics where at < now() - interval '60 days';
```
