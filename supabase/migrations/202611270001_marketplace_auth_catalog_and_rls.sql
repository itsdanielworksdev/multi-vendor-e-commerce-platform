begin;

create type public.marketplace_role as enum ('customer', 'seller', 'admin');
create type public.seller_status as enum ('pending', 'approved', 'rejected', 'suspended');
create type public.product_status as enum ('draft', 'active', 'archived');
create type public.order_status as enum ('pending', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 120),
  phone text check (phone is null or char_length(phone) <= 32),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 2048),
  role public.marketplace_role not null default 'customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.seller_profiles (
  id uuid primary key references public.profiles(id) on delete cascade,
  store_name text not null check (char_length(store_name) between 2 and 120),
  biography text not null default '' check (char_length(biography) <= 2000),
  status public.seller_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text not null default '' check (char_length(description) <= 500),
  is_active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.seller_profiles(id) on delete restrict,
  category_id uuid not null references public.categories(id) on delete restrict,
  name text not null check (char_length(name) between 1 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text not null default '' check (char_length(description) <= 10000),
  price numeric(12,2) not null check (price >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  inventory_count integer not null default 0 check (inventory_count >= 0),
  image_url text check (image_url is null or char_length(image_url) <= 2048),
  status public.product_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  status public.order_status not null default 'pending',
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  subtotal numeric(12,2) not null check (subtotal >= 0),
  shipping_total numeric(12,2) not null default 0 check (shipping_total >= 0),
  total numeric(12,2) not null check (total >= 0 and total = subtotal + shipping_total),
  shipping_name text not null check (char_length(shipping_name) between 1 and 160),
  shipping_address jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  seller_id uuid not null references public.seller_profiles(id) on delete restrict,
  product_name text not null check (char_length(product_name) between 1 and 160),
  quantity integer not null check (quantity between 1 and 100),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  created_at timestamptz not null default now()
);

create index products_public_catalog_idx on public.products (category_id, created_at desc) where status = 'active';
create index products_seller_idx on public.products (seller_id, created_at desc);
create index orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_seller_idx on public.order_items (seller_id, created_at desc);

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

create function public.set_marketplace_role(p_user_id uuid, p_role public.marketplace_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_count integer;
begin
  if (select auth.uid()) is null or not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_role = 'seller' and not exists (
    select 1 from public.seller_profiles s
    where s.id = p_user_id and s.status = 'approved'
  ) then
    raise exception 'seller profile must be approved before assigning seller role' using errcode = '23514';
  end if;
  if p_role <> 'admin' and exists (
    select 1 from public.profiles p where p.id = p_user_id and p.role = 'admin'
  ) then
    select count(*) into v_admin_count from public.profiles p where p.role = 'admin';
    if v_admin_count <= 1 then
      raise exception 'cannot remove the last administrator' using errcode = '23514';
    end if;
  end if;
  update public.profiles set role = p_role, updated_at = now() where id = p_user_id;
  if not found then
    raise exception 'profile not found' using errcode = 'P0002';
  end if;
end;
$$;

create function public.review_seller_application(p_seller_id uuid, p_approved boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  update public.seller_profiles
    set status = case when p_approved then 'approved'::public.seller_status else 'rejected'::public.seller_status end,
        updated_at = now()
    where id = p_seller_id;
  if not found then
    raise exception 'seller application not found' using errcode = 'P0002';
  end if;
  if p_approved then
    update public.profiles set role = 'seller', updated_at = now() where id = p_seller_id;
  else
    update public.profiles set role = 'customer', updated_at = now() where id = p_seller_id and role = 'seller';
  end if;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to anon, authenticated;
revoke all on function public.set_marketplace_role(uuid, public.marketplace_role) from public, anon;
grant execute on function public.set_marketplace_role(uuid, public.marketplace_role) to authenticated;
revoke all on function public.review_seller_application(uuid, boolean) from public, anon;
grant execute on function public.review_seller_application(uuid, boolean) to authenticated;

alter table public.profiles enable row level security;
alter table public.seller_profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

revoke all on public.profiles, public.seller_profiles, public.categories, public.products, public.orders, public.order_items from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, phone, avatar_url) on public.profiles to authenticated;
grant select on public.seller_profiles to authenticated;
grant insert (id, store_name, biography) on public.seller_profiles to authenticated;
grant update (store_name, biography) on public.seller_profiles to authenticated;
grant select on public.categories to anon, authenticated;
grant insert, update, delete on public.categories to authenticated;
grant select on public.products to anon, authenticated;
grant insert (seller_id, category_id, name, slug, description, price, currency, inventory_count, image_url) on public.products to authenticated;
grant update (category_id, name, slug, description, price, currency, inventory_count, image_url, status) on public.products to authenticated;
grant select on public.orders, public.order_items to authenticated;

create policy profiles_read_self_or_admin on public.profiles
  for select to authenticated using (id = (select auth.uid()) or (select public.is_admin()));
create policy profiles_update_self on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy seller_profiles_read_owner_or_admin on public.seller_profiles
  for select to authenticated using (id = (select auth.uid()) or (select public.is_admin()));
create policy seller_profiles_create_pending on public.seller_profiles
  for insert to authenticated with check (id = (select auth.uid()) and status = 'pending');
create policy seller_profiles_update_owner on public.seller_profiles
  for update to authenticated using (id = (select auth.uid()) and status = 'pending')
  with check (id = (select auth.uid()) and status = 'pending');
create policy seller_profiles_admin_update on public.seller_profiles
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy categories_read_active on public.categories
  for select to anon, authenticated using (is_active or (select public.is_admin()));
create policy categories_admin_insert on public.categories
  for insert to authenticated with check ((select public.is_admin()));
create policy categories_admin_update on public.categories
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy categories_admin_delete on public.categories
  for delete to authenticated using ((select public.is_admin()));

create policy products_read_published_or_owner_or_admin on public.products
  for select to anon, authenticated using (
    status = 'active'
    or seller_id = (select auth.uid())
    or (select public.is_admin())
  );
create policy products_create_own_seller on public.products
  for insert to authenticated with check (
    seller_id = (select auth.uid())
    and exists (
      select 1 from public.seller_profiles s
      where s.id = products.seller_id and s.status = 'approved'
    )
    and exists (select 1 from public.profiles p where p.id = products.seller_id and p.role = 'seller')
  );
create policy products_update_own_seller on public.products
  for update to authenticated using (
    seller_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = products.seller_id and p.role = 'seller')
  ) with check (
    seller_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = products.seller_id and p.role = 'seller')
  );
create policy products_admin_update on public.products
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy orders_read_buyer_or_admin on public.orders
  for select to authenticated using (buyer_id = (select auth.uid()) or (select public.is_admin()));
create policy order_items_read_buyer_seller_or_admin on public.order_items
  for select to authenticated using (
    seller_id = (select auth.uid())
    or exists (select 1 from public.orders o where o.id = order_items.order_id and o.buyer_id = (select auth.uid()))
    or (select public.is_admin())
  );

commit;
