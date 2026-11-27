begin;

create table public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity integer not null check (quantity between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cart_id, product_id)
);

create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  recipient_name text not null check (char_length(recipient_name) between 1 and 160),
  phone text not null check (char_length(phone) between 1 and 32),
  address_line1 text not null check (char_length(address_line1) between 1 and 240),
  address_line2 text check (address_line2 is null or char_length(address_line2) <= 240),
  city text not null check (char_length(city) between 1 and 120),
  region text not null check (char_length(region) between 1 and 120),
  postal_code text not null check (char_length(postal_code) between 1 and 32),
  country text not null check (char_length(country) between 2 and 80),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index customer_addresses_one_default_idx on public.customer_addresses(user_id) where is_default;
create index cart_items_cart_idx on public.cart_items(cart_id, created_at);

alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.customer_addresses enable row level security;

revoke all on public.carts, public.cart_items, public.customer_addresses from anon, authenticated;
grant select, insert, update on public.carts to authenticated;
grant select, insert, update, delete on public.cart_items to authenticated;
grant select, insert, update, delete on public.customer_addresses to authenticated;

create policy carts_owner_access on public.carts
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy cart_items_owner_access on public.cart_items
  for all to authenticated using (
    exists (select 1 from public.carts c where c.id = cart_items.cart_id and c.user_id = (select auth.uid()))
  ) with check (
    exists (select 1 from public.carts c where c.id = cart_items.cart_id and c.user_id = (select auth.uid()))
    and exists (select 1 from public.products p where p.id = cart_items.product_id and p.status = 'active')
  );
create policy customer_addresses_owner_access on public.customer_addresses
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.add_cart_item(p_product_id uuid, p_quantity integer default 1)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_cart_id uuid;
  v_inventory integer;
  v_status public.product_status;
  v_current integer;
begin
  if v_user_id is null then raise exception 'authentication required' using errcode = '42501'; end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 100 then raise exception 'invalid quantity' using errcode = '22023'; end if;
  select p.inventory_count, p.status into v_inventory, v_status
    from public.products p where p.id = p_product_id for update;
  if not found or v_status <> 'active' then raise exception 'product unavailable' using errcode = 'P0002'; end if;
  insert into public.carts(user_id) values (v_user_id)
    on conflict (user_id) do update set updated_at = now()
    returning id into v_cart_id;
  select ci.quantity into v_current from public.cart_items ci
    where ci.cart_id = v_cart_id and ci.product_id = p_product_id for update;
  if coalesce(v_current, 0) + p_quantity > least(v_inventory, 100) then
    raise exception 'requested quantity exceeds available stock' using errcode = '23514';
  end if;
  insert into public.cart_items(cart_id, product_id, quantity)
    values (v_cart_id, p_product_id, p_quantity)
    on conflict (cart_id, product_id) do update
      set quantity = public.cart_items.quantity + excluded.quantity, updated_at = now();
end;
$$;

revoke all on function public.add_cart_item(uuid, integer) from public, anon;
grant execute on function public.add_cart_item(uuid, integer) to authenticated;

commit;
