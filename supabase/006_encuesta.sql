-- Encuesta de la ronda 3: la familia contesta desde el móvil y el panel convierte las respuestas en tableros.
alter table public.game add column if not exists survey_open boolean not null default true;

create table public.survey_responses (
  respondent uuid not null,
  idx int not null,
  name text not null,
  answer text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (respondent, idx)
);
alter table public.survey_responses enable row level security;

-- Funciones: survey_questions(), submit_survey(respondent, name, answers), my_survey(respondent),
-- host_survey(pin), host_set_board(pin, idx, board), host_set_survey_open(pin, open).
-- (Aplicadas en Supabase como la migración 006_encuesta; ver el historial de migraciones del proyecto.)

-- 007: "vaciar" sin borrar filas. game.survey_epoch marca la tanda actual; survey_responses.epoch la de cada respuesta.
-- host_clear_survey(pin) suma 1 a survey_epoch y las funciones de la encuesta solo leen la tanda actual.
