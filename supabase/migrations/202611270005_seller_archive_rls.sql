begin;

drop policy if exists products_update_own_seller on public.products;

create policy products_update_own_seller on public.products
  for update to authenticated using (
    seller_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = products.seller_id and p.role = 'seller'
    )
    and exists (
      select 1 from public.seller_profiles s
      where s.id = products.seller_id and s.status = 'approved'
    )
  ) with check (
    seller_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = products.seller_id and p.role = 'seller'
    )
    and exists (
      select 1 from public.seller_profiles s
      where s.id = products.seller_id and s.status = 'approved'
    )
  );

commit;
