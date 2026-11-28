begin;

create function public.guard_order_item_snapshot()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.order_id is distinct from old.order_id
    or new.seller_id is distinct from old.seller_id
    or new.product_name is distinct from old.product_name
    or new.quantity is distinct from old.quantity
    or new.unit_price is distinct from old.unit_price
    or new.currency is distinct from old.currency then
    raise exception 'historical order item snapshots are immutable' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger order_items_guard_snapshot
before update on public.order_items
for each row execute function public.guard_order_item_snapshot();

commit;
