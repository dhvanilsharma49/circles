-- Admin: see every account (even ones in no circle) so test accounts can be cleaned up.
create or replace function public.admin_list_users()
returns table (user_id uuid, display_name text, is_admin boolean, created_at timestamptz, owned_circles int, circles int, days int, google boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return query
    select p.user_id, p.display_name, p.is_admin, p.created_at,
      (select count(*)::int from public.circles c where c.owner_id = p.user_id),
      (select count(*)::int from public.members m where m.user_id = p.user_id),
      (select count(*)::int from public.daily_summaries d where d.user_id = p.user_id),
      exists (select 1 from public.google_connections g where g.user_id = p.user_id)
    from public.profiles p order by p.is_admin desc, p.created_at;
end $$;
revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;
