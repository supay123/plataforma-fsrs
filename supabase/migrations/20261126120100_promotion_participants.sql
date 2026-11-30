-- Personas (dispositivos) que terminaron al menos un intento, por promoción.
create function public.edge_promotion_participants()
returns table (promotion_id uuid, participants bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select a.promotion_id, count(distinct a.device_token)
  from public.promotion_attempts a
  group by a.promotion_id
$$;

revoke all on function public.edge_promotion_participants() from public, anon, authenticated;
grant execute on function public.edge_promotion_participants() to service_role;
