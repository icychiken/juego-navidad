-- Quien envió una opinión puede borrarla (y su correo) desde el mismo móvil.
create or replace function public.forget_feedback(p_respondent uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  delete from feedback where respondent = p_respondent;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.forget_feedback(uuid) from public;
grant execute on function public.forget_feedback(uuid) to anon;
