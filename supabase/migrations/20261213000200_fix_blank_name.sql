-- Creating a circle must not require re-sending your name.
create or replace function public.create_circle(p_name text, p_display text default null)
returns table (id uuid, code text) language plpgsql security definer set search_path = '' as $$
declare c public.circles;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if (select count(*) from public.circles where owner_id = auth.uid()) >= 5 then raise exception 'You can own up to 5 circles'; end if;
  if p_display is not null and trim(p_display) <> '' then perform public.set_profile(p_display); end if;
  if not exists (select 1 from public.profiles where user_id = auth.uid()) then raise exception 'Add your name first'; end if;
  insert into public.circles (name, code, owner_id) values (left(trim(p_name), 40), private.new_code(p_name), auth.uid()) returning * into c;
  insert into public.members (circle_id, user_id, role) values (c.id, auth.uid(), 'owner');
  return query select c.id, c.code;
end $$;
revoke all on function public.create_circle(text,text) from public, anon;
grant execute on function public.create_circle(text,text) to authenticated;
