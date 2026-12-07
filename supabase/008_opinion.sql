-- 008: opiniones de quien juega + lista de espera de la app.
-- Cualquiera con el enlace #/opinion puede dejar (y corregir) su opinión desde su dispositivo.
-- Nadie puede leer la tabla directamente: solo el panel, con la clave de presentador.

create table if not exists public.feedback (
  respondent uuid primary key,
  liked text not null default '',
  change text not null default '',
  would_pay text check (would_pay in ('no', 'quizas', 'si')),
  price text check (price in ('<3', '3-5', '5-10', '>10')),
  email text,
  notify boolean not null default false,
  source text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
-- Sin políticas: el acceso es solo a través de las funciones de abajo.

create or replace function public.submit_feedback(
  p_respondent uuid, p_liked text, p_change text, p_would_pay text, p_price text,
  p_email text, p_notify boolean, p_source text
) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare em text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  if p_respondent is null then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  if em is not null and (length(em) > 120 or em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    return jsonb_build_object('ok', false, 'reason', 'email');
  end if;
  if em is not null and not coalesce(p_notify, false) then
    return jsonb_build_object('ok', false, 'reason', 'consent');
  end if;
  if coalesce(trim(p_liked), '') = '' and coalesce(trim(p_change), '') = '' and p_would_pay is null and em is null then
    return jsonb_build_object('ok', false, 'reason', 'empty');
  end if;
  insert into feedback(respondent, liked, change, would_pay, price, email, notify, source)
  values (p_respondent, left(trim(coalesce(p_liked, '')), 600), left(trim(coalesce(p_change, '')), 600),
          case when p_would_pay in ('no', 'quizas', 'si') then p_would_pay end,
          case when p_would_pay in ('quizas', 'si') and p_price in ('<3', '3-5', '5-10', '>10') then p_price end,
          em, em is not null, left(coalesce(p_source, ''), 40))
  on conflict (respondent) do update set
    liked = excluded.liked, change = excluded.change, would_pay = excluded.would_pay, price = excluded.price,
    email = excluded.email, notify = excluded.notify, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.my_feedback(p_respondent uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select to_jsonb(f) - 'respondent' - 'source' - 'created_at' - 'updated_at' from feedback f where respondent = p_respondent;
$$;

create or replace function public.host_feedback(p text) returns jsonb
language plpgsql stable security definer set search_path to 'public', 'private' as $$
begin
  perform _host(p);
  return coalesce((select jsonb_agg(to_jsonb(f) - 'respondent' order by f.created_at desc) from feedback f), '[]');
end $$;

revoke all on function public.submit_feedback(uuid, text, text, text, text, text, boolean, text) from public;
revoke all on function public.my_feedback(uuid) from public;
revoke all on function public.host_feedback(text) from public;
grant execute on function public.submit_feedback(uuid, text, text, text, text, text, boolean, text) to anon, authenticated;
grant execute on function public.my_feedback(uuid) to anon, authenticated;
grant execute on function public.host_feedback(text) to anon, authenticated;
