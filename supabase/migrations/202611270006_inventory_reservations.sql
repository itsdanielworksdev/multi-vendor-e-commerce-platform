begin;

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

alter table public.products
  add column reserved_count integer not null default 0,
  add constraint products_reserved_count_valid
    check (reserved_count >= 0 and reserved_count <= inventory_count);

alter table public.orders
  add column reservation_key uuid,
  add column inventory_reservation_state text not null default 'released'
    check (inventory_reservation_state in ('reserved', 'released', 'consumed')),
  add column reservation_expires_at timestamptz,
  add column reservation_closed_reason text
    check (reservation_closed_reason in ('expired', 'cancelled', 'paid')),
  add column cancelled_at timestamptz,
  add column paid_at timestamptz,
  add column payment_reference text
    check (payment_reference is null or char_length(payment_reference) between 1 and 200),
  add constraint orders_active_reservation_valid
    check (inventory_reservation_state <> 'reserved' or (status = 'pending' and reservation_expires_at is not null));

create unique index orders_buyer_reservation_key_uidx
  on public.orders (buyer_id, reservation_key)
  where reservation_key is not null;
create unique index orders_payment_reference_uidx
  on public.orders (payment_reference)
  where payment_reference is not null;
create unique index orders_one_active_reservation_per_buyer_uidx
  on public.orders (buyer_id)
  where inventory_reservation_state = 'reserved';
create index orders_pending_reservation_expiry_idx
  on public.orders (reservation_expires_at, id)
  where inventory_reservation_state = 'reserved';

create function public.prevent_delete_of_reserved_product()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.reserved_count > 0 then
    raise exception 'product has active inventory reservations' using errcode = '23514';
  end if;
  return old;
end;
$$;
revoke all on function public.prevent_delete_of_reserved_product() from public, anon, authenticated, service_role;

create trigger products_prevent_delete_while_reserved
  before delete on public.products
  for each row execute function public.prevent_delete_of_reserved_product();

create function public.release_order_reservation_locked(p_order_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expected_products integer;
  v_updated_products integer;
begin
  if p_reason not in ('expired', 'cancelled') then
    raise exception 'invalid reservation release reason' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.order_items oi
    where oi.order_id = p_order_id and oi.product_id is null
  ) then
    raise exception 'reserved order contains a missing product' using errcode = '23514';
  end if;

  select count(*) into v_expected_products
  from (
    select oi.product_id
    from public.order_items oi
    where oi.order_id = p_order_id
    group by oi.product_id
  ) as reserved_products;

  perform p.id
  from public.products p
  where p.id in (
    select oi.product_id from public.order_items oi
    where oi.order_id = p_order_id and oi.product_id is not null
  )
  order by p.id
  for update of p;

  update public.products p
  set reserved_count = p.reserved_count - reserved_lines.quantity,
      updated_at = clock_timestamp()
  from (
    select oi.product_id, sum(oi.quantity)::integer as quantity
    from public.order_items oi
    where oi.order_id = p_order_id
    group by oi.product_id
  ) as reserved_lines
  where p.id = reserved_lines.product_id
    and p.reserved_count >= reserved_lines.quantity;

  get diagnostics v_updated_products = row_count;
  if v_updated_products <> v_expected_products then
    raise exception 'reserved inventory ledger does not match product counters' using errcode = '23514';
  end if;

  update public.orders
  set status = 'cancelled',
      inventory_reservation_state = 'released',
      reservation_closed_reason = p_reason,
      cancelled_at = clock_timestamp(),
      updated_at = clock_timestamp()
  where id = p_order_id
    and inventory_reservation_state = 'reserved';
end;
$$;
revoke all on function public.release_order_reservation_locked(uuid, text) from public, anon, authenticated, service_role;

create function public.expire_inventory_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_expired integer := 0;
begin
  for v_order_id in
    select o.id
    from public.orders o
    where o.inventory_reservation_state = 'reserved'
      and o.status = 'pending'
      and o.reservation_expires_at <= clock_timestamp()
    order by o.reservation_expires_at, o.id
    for update skip locked
  loop
    perform public.release_order_reservation_locked(v_order_id, 'expired');
    v_expired := v_expired + 1;
  end loop;
  return v_expired;
end;
$$;
revoke all on function public.expire_inventory_reservations() from public, anon, authenticated, service_role;
grant execute on function public.expire_inventory_reservations() to service_role;

create or replace function public.add_cart_item(p_product_id uuid, p_quantity integer default 1)
returns void
language plpgsql
security definer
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

  insert into public.carts(user_id) values (v_user_id)
    on conflict (user_id) do update set updated_at = clock_timestamp()
    returning id into v_cart_id;

  select p.inventory_count, p.status into v_inventory, v_status
  from public.products p where p.id = p_product_id for update;
  if not found or v_status <> 'active' then raise exception 'product unavailable' using errcode = 'P0002'; end if;

  select ci.quantity into v_current
  from public.cart_items ci
  where ci.cart_id = v_cart_id and ci.product_id = p_product_id
  for update;
  if coalesce(v_current, 0) + p_quantity > least(v_inventory, 100) then
    raise exception 'requested quantity exceeds stock' using errcode = '23514';
  end if;

  insert into public.cart_items(cart_id, product_id, quantity)
    values (v_cart_id, p_product_id, p_quantity)
    on conflict (cart_id, product_id) do update
      set quantity = public.cart_items.quantity + excluded.quantity,
          updated_at = clock_timestamp();
end;
$$;
revoke all on function public.add_cart_item(uuid, integer) from public, anon;
grant execute on function public.add_cart_item(uuid, integer) to authenticated;

revoke insert, update, delete on public.carts from authenticated;
grant select on public.carts to authenticated;
revoke insert on public.cart_items from authenticated;
grant select, update, delete on public.cart_items to authenticated;

create function public.create_inventory_reservation(p_address_id uuid, p_idempotency_key uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_buyer_id uuid := (select auth.uid());
  v_cart_id uuid;
  v_order_id uuid;
  v_existing_order_id uuid;
  v_shipping_name text;
  v_shipping_address jsonb;
  v_currency text;
  v_subtotal numeric(12,2) := 0;
  v_line record;
  v_line_count integer := 0;
begin
  if v_buyer_id is null then raise exception 'authentication required' using errcode = '42501'; end if;
  if p_address_id is null or p_idempotency_key is null then
    raise exception 'address and idempotency key are required' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_buyer_id::text || ':' || p_idempotency_key::text, 0)
  );
  perform public.expire_inventory_reservations();

  select o.id into v_existing_order_id
  from public.orders o
  where o.buyer_id = v_buyer_id and o.reservation_key = p_idempotency_key;
  if found then return v_existing_order_id; end if;

  if exists (
    select 1 from public.orders o
    where o.buyer_id = v_buyer_id and o.inventory_reservation_state = 'reserved'
  ) then
    raise exception 'an active inventory reservation already exists' using errcode = '23505';
  end if;

  select c.id into v_cart_id from public.carts c where c.user_id = v_buyer_id for update;
  if not found then raise exception 'cart is empty' using errcode = 'P0002'; end if;

  select a.recipient_name,
         jsonb_build_object(
           'phone', a.phone,
           'address_line1', a.address_line1,
           'address_line2', a.address_line2,
           'city', a.city,
           'region', a.region,
           'postal_code', a.postal_code,
           'country', a.country
         )
  into v_shipping_name, v_shipping_address
  from public.customer_addresses a
  where a.id = p_address_id and a.user_id = v_buyer_id;
  if not found then raise exception 'delivery address not found' using errcode = 'P0002'; end if;

  perform ci.id
  from public.cart_items ci
  where ci.cart_id = v_cart_id
  order by ci.id
  for update;
  if not found then raise exception 'cart is empty' using errcode = 'P0002'; end if;

  perform p.id
  from public.products p
  where p.id in (select ci.product_id from public.cart_items ci where ci.cart_id = v_cart_id)
  order by p.id
  for update;

  for v_line in
    select p.id as product_id, p.seller_id, p.name as product_name, p.price, p.currency,
           sum(ci.quantity)::integer as quantity, p.inventory_count, p.reserved_count, p.status
    from public.cart_items ci
    join public.products p on p.id = ci.product_id
    where ci.cart_id = v_cart_id
    group by p.id, p.seller_id, p.name, p.price, p.currency, p.inventory_count, p.reserved_count, p.status
    order by p.id
  loop
    v_line_count := v_line_count + 1;
    if v_line.status <> 'active' then raise exception 'product unavailable' using errcode = 'P0002'; end if;
    if v_line.quantity < 1 or v_line.quantity > 100 then raise exception 'invalid cart quantity' using errcode = '22023'; end if;
    if v_line.inventory_count - v_line.reserved_count < v_line.quantity then
      raise exception 'requested quantity exceeds available stock' using errcode = '23514';
    end if;
    if v_currency is null then
      v_currency := v_line.currency;
    elsif v_currency <> v_line.currency then
      raise exception 'all items in a reservation must use the same currency' using errcode = '22023';
    end if;

    update public.products
    set reserved_count = reserved_count + v_line.quantity,
        updated_at = clock_timestamp()
    where id = v_line.product_id;
    v_subtotal := v_subtotal + v_line.price * v_line.quantity;
  end loop;

  if v_line_count = 0 then raise exception 'cart is empty' using errcode = 'P0002'; end if;

  insert into public.orders (
    buyer_id, status, currency, subtotal, shipping_total, total,
    shipping_name, shipping_address, reservation_key,
    inventory_reservation_state, reservation_expires_at
  ) values (
    v_buyer_id, 'pending', v_currency, v_subtotal, 0, v_subtotal,
    v_shipping_name, v_shipping_address, p_idempotency_key,
    'reserved', clock_timestamp() + interval '15 minutes'
  ) returning id into v_order_id;

  insert into public.order_items (order_id, product_id, seller_id, product_name, quantity, unit_price)
  select v_order_id, p.id, p.seller_id, p.name, ci.quantity, p.price
  from public.cart_items ci
  join public.products p on p.id = ci.product_id
  where ci.cart_id = v_cart_id
  order by p.id;

  return v_order_id;
end;
$$;
revoke all on function public.create_inventory_reservation(uuid, uuid) from public, anon;
grant execute on function public.create_inventory_reservation(uuid, uuid) to authenticated;

create function public.cancel_inventory_reservation(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_state text;
  v_expires_at timestamptz;
begin
  if v_user_id is null then raise exception 'authentication required' using errcode = '42501'; end if;
  select o.inventory_reservation_state, o.reservation_expires_at
  into v_state, v_expires_at
  from public.orders o
  where o.id = p_order_id and o.buyer_id = v_user_id
  for update;
  if not found then raise exception 'reservation not found' using errcode = 'P0002'; end if;
  if v_state = 'released' then return; end if;
  if v_state = 'consumed' then raise exception 'paid reservation cannot be cancelled' using errcode = '23514'; end if;

  if v_expires_at <= clock_timestamp() then
    perform public.release_order_reservation_locked(p_order_id, 'expired');
  else
    perform public.release_order_reservation_locked(p_order_id, 'cancelled');
  end if;
end;
$$;
revoke all on function public.cancel_inventory_reservation(uuid) from public, anon;
grant execute on function public.cancel_inventory_reservation(uuid) to authenticated;

create function public.complete_inventory_reservation(p_order_id uuid, p_payment_reference text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.order_status;
  v_state text;
  v_expires_at timestamptz;
  v_payment_reference text;
  v_expected_products integer;
  v_updated_products integer;
begin
  if p_order_id is null or p_payment_reference is null
     or char_length(btrim(p_payment_reference)) not between 1 and 200 then
    raise exception 'order and payment reference are required' using errcode = '22023';
  end if;

  select o.status, o.inventory_reservation_state, o.reservation_expires_at, o.payment_reference
  into v_status, v_state, v_expires_at, v_payment_reference
  from public.orders o where o.id = p_order_id for update;
  if not found then return false; end if;

  if v_state = 'consumed' then
    return v_payment_reference = btrim(p_payment_reference);
  end if;
  if v_state <> 'reserved' or v_status <> 'pending' then return false; end if;
  if v_expires_at <= clock_timestamp() then
    perform public.release_order_reservation_locked(p_order_id, 'expired');
    return false;
  end if;
  if exists (
    select 1 from public.orders o
    where o.payment_reference = btrim(p_payment_reference) and o.id <> p_order_id
  ) then
    return false;
  end if;
  if exists (
    select 1 from public.order_items oi
    where oi.order_id = p_order_id and oi.product_id is null
  ) then
    raise exception 'reserved order contains a missing product' using errcode = '23514';
  end if;

  select count(*) into v_expected_products
  from (
    select oi.product_id from public.order_items oi
    where oi.order_id = p_order_id group by oi.product_id
  ) as reserved_products;

  perform p.id
  from public.products p
  where p.id in (
    select oi.product_id from public.order_items oi
    where oi.order_id = p_order_id and oi.product_id is not null
  )
  order by p.id
  for update of p;

  begin
    update public.products p
    set inventory_count = p.inventory_count - reserved_lines.quantity,
        reserved_count = p.reserved_count - reserved_lines.quantity,
        updated_at = clock_timestamp()
    from (
      select oi.product_id, sum(oi.quantity)::integer as quantity
      from public.order_items oi
      where oi.order_id = p_order_id
      group by oi.product_id
    ) as reserved_lines
    where p.id = reserved_lines.product_id
      and p.reserved_count >= reserved_lines.quantity
      and p.inventory_count >= reserved_lines.quantity;

    get diagnostics v_updated_products = row_count;
    if v_updated_products <> v_expected_products then
      raise exception 'reserved inventory ledger does not match product counters' using errcode = '23514';
    end if;

    update public.orders
    set status = 'paid',
        inventory_reservation_state = 'consumed',
        reservation_closed_reason = 'paid',
        payment_reference = btrim(p_payment_reference),
        paid_at = clock_timestamp(),
        updated_at = clock_timestamp()
    where id = p_order_id and inventory_reservation_state = 'reserved';
  exception when unique_violation then
    return false;
  end;

  return true;
end;
$$;
revoke all on function public.complete_inventory_reservation(uuid, text) from public, anon, authenticated;
grant execute on function public.complete_inventory_reservation(uuid, text) to service_role;

-- Only a verified server-side payment callback should invoke the service-role completion RPC.
do $$
declare
  v_job_id bigint;
begin
  select j.jobid into v_job_id
  from cron.job j
  where j.jobname = 'expire-inventory-reservations'
    and j.username = current_user;
  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
  perform cron.schedule(
    'expire-inventory-reservations',
    '* * * * *',
    'select public.expire_inventory_reservations();'
  );

  if (select count(*) from cron.job j where j.jobname = 'expire-inventory-reservations') <> 1
     or not exists (
       select 1
       from cron.job j
       where j.jobname = 'expire-inventory-reservations'
         and j.schedule = '* * * * *'
         and j.command = 'select public.expire_inventory_reservations();'
         and j.username = current_user
         and j.active
     ) then
    raise exception 'inventory reservation expiry job was not registered correctly';
  end if;
end;
$$;

commit;
