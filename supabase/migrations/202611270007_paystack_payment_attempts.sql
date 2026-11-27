begin;

create unique index orders_id_buyer_id_uidx on public.orders (id, buyer_id);

create table public.payment_attempts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null,
  buyer_id uuid not null,
  reference text not null unique check (reference ~ '^[A-Za-z0-9.=-]{1,100}$'),
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null check (currency = 'NGN'),
  status text not null default 'initializing'
    check (status in ('initializing', 'pending', 'succeeded', 'failed', 'refund_required')),
  authorization_url text check (authorization_url is null or authorization_url like 'https://checkout.paystack.com/%'),
  provider_transaction_id text unique
    check (provider_transaction_id is null or provider_transaction_id ~ '^[0-9]{1,20}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_verified_at timestamptz,
  paid_at timestamptz,
  constraint payment_attempts_one_per_order unique (order_id),
  constraint payment_attempts_order_buyer_fk
    foreign key (order_id, buyer_id) references public.orders(id, buyer_id) on delete cascade
);

create table public.paystack_webhook_events (
  id uuid primary key default gen_random_uuid(),
  payment_attempt_id uuid not null references public.payment_attempts(id) on delete cascade,
  event_type text not null check (event_type in ('charge.success', 'charge.failed')),
  transaction_id text not null check (transaction_id ~ '^[0-9]{1,20}$'),
  reference text not null,
  delivery_count integer not null default 1 check (delivery_count > 0),
  first_received_at timestamptz not null default now(),
  last_received_at timestamptz not null default now(),
  processed_at timestamptz not null default now(),
  unique (event_type, transaction_id)
);

create index payment_attempts_buyer_created_idx
  on public.payment_attempts (buyer_id, created_at desc);

alter table public.payment_attempts enable row level security;
alter table public.paystack_webhook_events enable row level security;

revoke all on public.payment_attempts from public, anon, authenticated;
grant select on public.payment_attempts to authenticated;
grant select, insert, update on public.payment_attempts to service_role;
create policy payment_attempts_read_own
  on public.payment_attempts for select to authenticated
  using (buyer_id = (select auth.uid()));

revoke all on public.paystack_webhook_events from public, anon, authenticated;
grant select, insert, update on public.paystack_webhook_events to service_role;

create function public.record_paystack_verification(
  p_reference text,
  p_actual_reference text,
  p_transaction_id text,
  p_domain text,
  p_status text,
  p_amount_kobo bigint,
  p_currency text,
  p_paid_at timestamptz default null,
  p_event_type text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.payment_attempts%rowtype;
  v_order public.orders%rowtype;
  v_completed boolean := false;
  v_event_rows integer;
begin
  if p_reference is null or p_actual_reference is null or p_domain is null
     or p_transaction_id is null or p_transaction_id !~ '^[0-9]{1,20}$'
     or p_status is null or p_status not in ('success', 'failed', 'abandoned', 'pending')
     or p_amount_kobo is null or p_amount_kobo < 0
     or p_currency is null or p_currency !~ '^[A-Z]{3}$' then
    raise exception 'invalid verified payment result' using errcode = '22023';
  end if;
  if p_event_type is not null and p_event_type not in ('charge.success', 'charge.failed') then
    raise exception 'unsupported webhook event' using errcode = '22023';
  end if;

  select * into v_attempt
  from public.payment_attempts pa
  where pa.reference = p_reference
  for update;
  if not found then return 'not_found'; end if;

  select * into v_order
  from public.orders o
  where o.id = v_attempt.order_id and o.buyer_id = v_attempt.buyer_id
  for update;
  if not found then return 'not_found'; end if;

  if p_event_type is not null then
    insert into public.paystack_webhook_events (
      payment_attempt_id, event_type, transaction_id, reference
    ) values (
      v_attempt.id, p_event_type, p_transaction_id, p_reference
    )
    on conflict (event_type, transaction_id) do update
      set delivery_count = public.paystack_webhook_events.delivery_count + 1,
          last_received_at = clock_timestamp(),
          processed_at = clock_timestamp()
      where public.paystack_webhook_events.payment_attempt_id = excluded.payment_attempt_id
        and public.paystack_webhook_events.reference = excluded.reference;

    get diagnostics v_event_rows = row_count;
    if v_event_rows = 0 then
      raise exception 'webhook transaction is already linked to another payment' using errcode = '23505';
    end if;
  end if;

  if v_attempt.status = 'succeeded'
     and v_order.inventory_reservation_state = 'consumed'
     and v_order.payment_reference = p_reference then
    return 'succeeded';
  end if;

  if v_attempt.provider_transaction_id is not null
     and v_attempt.provider_transaction_id <> p_transaction_id then
    if v_order.inventory_reservation_state = 'reserved' then
      perform public.release_order_reservation_locked(
        v_order.id,
        case when v_order.reservation_expires_at <= clock_timestamp() then 'expired' else 'cancelled' end
      );
    end if;
    update public.payment_attempts
    set status = 'refund_required', updated_at = clock_timestamp(), last_verified_at = clock_timestamp()
    where id = v_attempt.id;
    return 'refund_required';
  end if;

  if p_status = 'pending' then
    update public.payment_attempts
    set status = case when status = 'initializing' then 'pending' else status end,
        provider_transaction_id = coalesce(provider_transaction_id, p_transaction_id),
        updated_at = clock_timestamp(),
        last_verified_at = clock_timestamp()
    where id = v_attempt.id and status in ('initializing', 'pending');
    return coalesce((select pa.status from public.payment_attempts pa where pa.id = v_attempt.id), 'pending');
  end if;

  if p_status in ('failed', 'abandoned') then
    if v_attempt.status in ('failed', 'refund_required') then return v_attempt.status; end if;
    if v_order.inventory_reservation_state = 'reserved' then
      perform public.release_order_reservation_locked(
        v_order.id,
        case when v_order.reservation_expires_at <= clock_timestamp() then 'expired' else 'cancelled' end
      );
    end if;
    update public.payment_attempts
    set status = 'failed',
        provider_transaction_id = coalesce(provider_transaction_id, p_transaction_id),
        updated_at = clock_timestamp(),
        last_verified_at = clock_timestamp()
    where id = v_attempt.id;
    return 'failed';
  end if;

  if p_status = 'success' then
    if p_actual_reference <> p_reference
       or p_domain <> 'test'
       or p_amount_kobo <> v_attempt.amount_kobo
       or p_currency <> v_attempt.currency
       or v_order.currency <> p_currency then
      if v_order.inventory_reservation_state = 'reserved' then
        perform public.release_order_reservation_locked(
          v_order.id,
          case when v_order.reservation_expires_at <= clock_timestamp() then 'expired' else 'cancelled' end
        );
      end if;
      update public.payment_attempts
      set status = 'refund_required',
          provider_transaction_id = coalesce(provider_transaction_id, p_transaction_id),
          updated_at = clock_timestamp(),
          last_verified_at = clock_timestamp(),
          paid_at = p_paid_at
      where id = v_attempt.id;
      return 'refund_required';
    end if;

    if v_order.inventory_reservation_state = 'reserved'
       and v_order.reservation_expires_at > clock_timestamp() then
      v_completed := public.complete_inventory_reservation(v_order.id, p_reference);
    elsif v_order.inventory_reservation_state = 'consumed'
       and v_order.payment_reference = p_reference then
      v_completed := true;
    elsif v_order.inventory_reservation_state = 'reserved' then
      perform public.release_order_reservation_locked(v_order.id, 'expired');
    end if;

    if v_completed then
      update public.payment_attempts
      set status = 'succeeded',
          provider_transaction_id = coalesce(provider_transaction_id, p_transaction_id),
          updated_at = clock_timestamp(),
          last_verified_at = clock_timestamp(),
          paid_at = coalesce(p_paid_at, clock_timestamp())
      where id = v_attempt.id;
      return 'succeeded';
    end if;

    update public.payment_attempts
    set status = 'refund_required',
        provider_transaction_id = coalesce(provider_transaction_id, p_transaction_id),
        updated_at = clock_timestamp(),
        last_verified_at = clock_timestamp(),
        paid_at = p_paid_at
    where id = v_attempt.id;
    return 'refund_required';
  end if;

  return v_attempt.status;
end;
$$;

revoke all on function public.record_paystack_verification(text, text, text, text, text, bigint, text, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.record_paystack_verification(text, text, text, text, text, bigint, text, timestamptz, text)
  to service_role;

commit;
