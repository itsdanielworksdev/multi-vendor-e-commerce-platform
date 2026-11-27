begin;

create function public.record_paystack_reversal(
  p_reference text,
  p_transaction_id text,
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
  v_event_rows integer;
begin
  if p_reference is null or p_reference !~ '^[A-Za-z0-9.=-]{1,100}$'
     or p_transaction_id is null or p_transaction_id !~ '^[0-9]{1,20}$'
     or (p_event_type is not null and p_event_type not in ('charge.success', 'charge.failed')) then
    raise exception 'invalid reversed payment result' using errcode = '22023';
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
      paid_at = coalesce(p_paid_at, paid_at)
  where id = v_attempt.id;

  return 'refund_required';
end;
$$;

revoke all on function public.record_paystack_reversal(text, text, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.record_paystack_reversal(text, text, timestamptz, text)
  to service_role;

commit;
