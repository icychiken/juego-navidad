-- Número de Bizum para apoyar el desarrollo. Se guarda aquí y no en el código, que es público.
-- Para activarlo: insert into settings values ('bizum', '6XX XXX XXX'), ('bizum_name', 'Lucas');
-- Para quitarlo: delete from settings where key in ('bizum', 'bizum_name');
create table if not exists public.settings (key text primary key, value text not null default '');
alter table public.settings enable row level security;
create or replace function public.support_info() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('bizum', coalesce((select value from settings where key = 'bizum'), ''),
                            'name', coalesce((select value from settings where key = 'bizum_name'), ''));
$$;
revoke execute on function public.support_info() from public;
grant execute on function public.support_info() to anon;
