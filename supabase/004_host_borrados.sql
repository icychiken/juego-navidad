-- Funciones del panel que borran datos (puntuar de nuevo, deshacer, cambiar parejas, reiniciar).
-- Pegar en Supabase → SQL Editor → Run.

alter table public.pair_secrets drop constraint pair_secrets_pair_id_fkey,
  add constraint pair_secrets_pair_id_fkey foreign key (pair_id) references public.pairs on delete cascade;
alter table public.answers drop constraint answers_pair_id_fkey,
  add constraint answers_pair_id_fkey foreign key (pair_id) references public.pairs on delete cascade;
alter table public.votes drop constraint votes_voter_fkey,
  add constraint votes_voter_fkey foreign key (voter) references public.pairs on delete cascade;
alter table public.votes drop constraint votes_answer_id_fkey,
  add constraint votes_answer_id_fkey foreign key (answer_id) references public.answers on delete cascade;
alter table public.score_events drop constraint score_events_pair_id_fkey,
  add constraint score_events_pair_id_fkey foreign key (pair_id) references public.pairs on delete cascade;

create or replace function public.host_save_pairs(p text, list jsonb) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare r jsonb;
begin
  perform _host(p);
  delete from pairs where id not in (
    select (x->>'id')::uuid from jsonb_array_elements(list) x where x ? 'id' and x->>'id' <> '');
  for r in select * from jsonb_array_elements(list) loop
    if r ? 'id' and r->>'id' <> '' then
      update pairs set members = r->>'members', slot = (r->>'slot')::int,
        is_bot = coalesce((r->>'is_bot')::boolean, false)
      where id = (r->>'id')::uuid;
    else
      insert into pairs(members, slot, is_bot)
      values (r->>'members', (r->>'slot')::int, coalesce((r->>'is_bot')::boolean, false));
    end if;
  end loop;
  return host_pairs(p);
end $$;

create or replace function public.host_set_scores(p text, p_tag text, events jsonb) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform _host(p);
  delete from score_events where tag = p_tag;
  insert into score_events(pair_id, round, points, tag, reason)
  select (e->>'pair_id')::uuid, (e->>'round')::int, (e->>'points')::int, p_tag, e->>'reason'
  from jsonb_array_elements(coalesce(events,'[]')) e
  where (e->>'points')::int <> 0;
end $$;

create or replace function public.host_undo_score(p text) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform _host(p);
  delete from score_events where id = (select max(id) from score_events);
end $$;

create or replace function public.host_reset(p text) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform _host(p);
  delete from votes where true;
  delete from answers where true;
  delete from score_events where true;
  delete from answer_counts where true;
  update pairs set joined = false, team_name = null, emoji = null, turron_round = null where true;
  update pair_secrets set token = gen_random_uuid(), join_code = _code() where true;
  update game set round = 0, phase = 'intro', item = 0, step = 0, item_started_at = null,
    timer_ends_at = null, scoreboard_hidden = false, drawer_pair = null, lobby_stage = 'qr',
    updated_at = now() where id = 1;
end $$;
