alter table public.products alter column currency set default 'NGN';

create function public.guard_product_currency()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.currency <> 'NGN' and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'new marketplace listings must use NGN' using errcode = '22023';
  end if;

  if tg_op = 'UPDATE' and new.currency is distinct from old.currency
    and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'product currency cannot be changed implicitly' using errcode = '22023';
  end if;

  return new;
end;
$$;

create trigger products_guard_currency
before insert or update of currency on public.products
for each row execute function public.guard_product_currency();

revoke update (currency) on public.products from authenticated;

alter table public.order_items add column currency text;
update public.order_items oi
set currency = o.currency
from public.orders o
where o.id = oi.order_id;
alter table public.order_items alter column currency set not null;
alter table public.order_items
  add constraint order_items_currency_format check (currency ~ '^[A-Z]{3}$');

create function public.set_order_item_currency()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_order_currency text;
begin
  select o.currency into v_order_currency
  from public.orders o
  where o.id = new.order_id;

  if v_order_currency is null then
    raise exception 'order not found for order item' using errcode = '23503';
  end if;

  if new.currency is null then
    new.currency := v_order_currency;
  elsif new.currency <> v_order_currency then
    raise exception 'order item currency must match its order' using errcode = '22023';
  end if;

  if tg_op = 'UPDATE' and (new.currency is distinct from old.currency or new.unit_price is distinct from old.unit_price) then
    raise exception 'historical order item prices and currencies are immutable' using errcode = '22023';
  end if;

  return new;
end;
$$;

create trigger order_items_set_currency
before insert or update of currency, unit_price on public.order_items
for each row execute function public.set_order_item_currency();

create function public.guard_order_money_snapshot()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.currency is distinct from old.currency
    or new.subtotal is distinct from old.subtotal
    or new.shipping_total is distinct from old.shipping_total
    or new.total is distinct from old.total then
    raise exception 'historical order amounts and currency are immutable' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger orders_guard_money_snapshot
before update of currency, subtotal, shipping_total, total on public.orders
for each row execute function public.guard_order_money_snapshot();

-- Read-only audit for a controlled import/repricing review; existing USD rows are intentionally unchanged.
create view public.product_currency_audit as
select currency, count(*)::bigint as product_count
from public.products
group by currency;
revoke all on public.product_currency_audit from public, anon, authenticated;
