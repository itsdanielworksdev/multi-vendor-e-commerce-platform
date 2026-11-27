begin;

create or replace function public.get_public_seller_profiles(p_seller_ids uuid[])
returns table (id uuid, store_name text, biography text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.store_name, s.biography
  from public.seller_profiles as s
  where s.id = any(p_seller_ids)
    and s.status = 'approved'
    and exists (
      select 1
      from public.products as p
      where p.seller_id = s.id
        and p.status = 'active'
    );
$$;

revoke all on function public.get_public_seller_profiles(uuid[]) from public, anon, authenticated;
grant execute on function public.get_public_seller_profiles(uuid[]) to anon, authenticated;

commit;
