begin;

alter table public.orders
  add column is_demo boolean not null default false;

alter table public.order_items
  add column fulfillment_status text not null default 'unfulfilled'
    check (fulfillment_status in ('unfulfilled', 'processing', 'shipped', 'delivered')),
  add column tracking_carrier text
    check (tracking_carrier is null or char_length(btrim(tracking_carrier)) between 1 and 60),
  add column tracking_number text
    check (tracking_number is null or char_length(btrim(tracking_number)) between 1 and 80),
  add column shipped_at timestamptz,
  add column delivered_at timestamptz,
  add constraint order_items_tracking_required_for_shipment
    check (fulfillment_status not in ('shipped', 'delivered') or (tracking_carrier is not null and tracking_number is not null and shipped_at is not null)),
  add constraint order_items_delivery_requires_shipment
    check (fulfillment_status <> 'delivered' or delivered_at is not null);

create index order_items_seller_fulfillment_idx
  on public.order_items (seller_id, fulfillment_status, created_at desc);

revoke update on public.order_items from public, anon, authenticated;

create function public.get_seller_demo_order_items()
returns table (
  order_id uuid,
  order_created_at timestamptz,
  order_status text,
  shipping_name text,
  shipping_address jsonb,
  order_item_id uuid,
  product_name text,
  quantity integer,
  unit_price numeric,
  currency text,
  fulfillment_status text,
  tracking_carrier text,
  tracking_number text,
  shipped_at timestamptz,
  delivered_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles p
    join public.seller_profiles sp on sp.id = p.id
    where p.id = (select auth.uid()) and p.role = 'seller' and sp.status = 'approved'
  ) then
    raise exception 'approved seller account required' using errcode = '42501';
  end if;

  return query
  select o.id, o.created_at, o.status::text, o.shipping_name, o.shipping_address,
         oi.id, oi.product_name, oi.quantity, oi.unit_price, oi.currency,
         oi.fulfillment_status, oi.tracking_carrier, oi.tracking_number, oi.shipped_at, oi.delivered_at
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where oi.seller_id = (select auth.uid())
    and o.is_demo
    and o.status = 'pending'
    and o.inventory_reservation_state = 'released'
  order by o.created_at desc, oi.created_at asc
  limit 100;
end;
$$;
revoke all on function public.get_seller_demo_order_items() from public, anon;
grant execute on function public.get_seller_demo_order_items() to authenticated;

create function public.advance_demo_order_fulfillment(
  p_order_item_id uuid,
  p_next_status text,
  p_tracking_carrier text default null,
  p_tracking_number text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seller_id uuid := (select auth.uid());
  v_current_status text;
  v_is_demo boolean;
  v_order_status text;
  v_reservation_state text;
  v_carrier text := nullif(btrim(p_tracking_carrier), '');
  v_tracking_number text := nullif(btrim(p_tracking_number), '');
begin
  if v_seller_id is null then raise exception 'authentication required' using errcode = '42501'; end if;
  if not exists (
    select 1 from public.profiles p
    join public.seller_profiles sp on sp.id = p.id
    where p.id = v_seller_id and p.role = 'seller' and sp.status = 'approved'
  ) then
    raise exception 'approved seller account required' using errcode = '42501';
  end if;

  select oi.fulfillment_status, o.is_demo, o.status::text, o.inventory_reservation_state
  into v_current_status, v_is_demo, v_order_status, v_reservation_state
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where oi.id = p_order_item_id and oi.seller_id = v_seller_id
  for update of oi;

  if not found or not v_is_demo or v_order_status <> 'pending' or v_reservation_state <> 'released' then
    raise exception 'pending unpaid demo order item not found' using errcode = 'P0002';
  end if;

  if p_next_status = 'processing' and v_current_status = 'unfulfilled' then
    update public.order_items set fulfillment_status = 'processing' where id = p_order_item_id;
  elsif p_next_status = 'shipped' and v_current_status = 'processing' then
    if v_carrier is null or char_length(v_carrier) > 60 or v_tracking_number is null or char_length(v_tracking_number) > 80 then
      raise exception 'valid carrier and tracking number are required' using errcode = '22023';
    end if;
    update public.order_items
    set fulfillment_status = 'shipped', tracking_carrier = v_carrier,
        tracking_number = v_tracking_number, shipped_at = clock_timestamp()
    where id = p_order_item_id;
  elsif p_next_status = 'delivered' and v_current_status = 'shipped' then
    update public.order_items
    set fulfillment_status = 'delivered', delivered_at = clock_timestamp()
    where id = p_order_item_id;
  else
    raise exception 'invalid fulfillment status transition' using errcode = '23514';
  end if;
end;
$$;
revoke all on function public.advance_demo_order_fulfillment(uuid, text, text, text) from public, anon;
grant execute on function public.advance_demo_order_fulfillment(uuid, text, text, text) to authenticated;

commit;
