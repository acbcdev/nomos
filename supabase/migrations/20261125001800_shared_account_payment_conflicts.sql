create table public.business_account_payment_conflicts (
  operation_id uuid primary key,
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  account_id uuid not null references public.business_accounts(id),
  payment_id uuid not null references public.business_account_payments(id),
  device_id text not null,
  actor_id uuid not null references auth.users(id),
  received_minor_units text not null check(received_minor_units ~ '^(0|[1-9][0-9]*)$'),
  status text not null default 'pending' check(status in ('pending','resolved')),
  outcome text check(outcome in ('duplicate','two_collections')),
  reason text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique(operation_id,business_id)
);
alter table public.business_account_payment_conflicts enable row level security;
revoke all on public.business_account_payment_conflicts from public,anon,authenticated;

create table public.business_account_payment_conflict_history (
  operation_id uuid not null,
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  outcome text not null check(outcome in ('duplicate','two_collections')),
  reason text not null check(char_length(trim(reason)) between 1 and 500),
  reviewed_by uuid not null references auth.users(id),
  reviewed_at timestamptz not null default now(),
  primary key(operation_id,business_id)
);
alter table public.business_account_payment_conflict_history enable row level security;
revoke all on public.business_account_payment_conflict_history from public,anon,authenticated;

create function public.record_business_account_payment_conflict(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_account_id uuid,p_received text)
returns public.business_account_payment_conflicts language plpgsql security definer set search_path = '' as $$
declare existing public.business_account_payment_conflicts; payment public.business_account_payments;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.collect') then raise exception 'Permiso de cobro requerido para reportar el conflicto' using errcode='42501'; end if;
  if p_received !~ '^(0|[1-9][0-9]*)$' or char_length(p_received)>30 then raise exception 'Efectivo recibido inválido'; end if;
  select * into existing from public.business_account_payment_conflicts where operation_id=p_operation_id;
  if found then
    if existing.business_id=p_business_id and existing.account_id=p_account_id and existing.received_minor_units=p_received then return existing; end if;
    raise exception 'Identificador de conflicto ya usado' using errcode='23505';
  end if;
  select * into payment from public.business_account_payments where business_id=p_business_id and account_id=p_account_id;
  if not found or payment.operation_id=p_operation_id then raise exception 'No hay otro cobro confirmado que entre en conflicto con este registro'; end if;
  insert into public.business_account_payment_conflicts(operation_id,business_id,account_id,payment_id,device_id,actor_id,received_minor_units)
    values(p_operation_id,p_business_id,p_account_id,payment.id,p_device_id,p_actor_id,p_received) returning * into existing;
  return existing;
end;
$$;
revoke all on function public.record_business_account_payment_conflict(uuid,uuid,text,uuid,uuid,text) from public,anon;
grant execute on function public.record_business_account_payment_conflict(uuid,uuid,text,uuid,uuid,text) to authenticated;

create function public.list_business_account_payment_conflicts(p_business_id uuid)
returns table(operation_id uuid,account_id uuid,account_name text,table_id uuid,payment_id uuid,account_total_minor_units text,received_minor_units text,device_id text,actor text,created_at timestamptz,status text,outcome text,reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'operations.review') then raise exception 'Permiso para revisar operaciones requerido' using errcode='42501'; end if;
  return query select c.operation_id,c.account_id,a.name,a.table_id,c.payment_id,p.total_minor_units,c.received_minor_units,c.device_id,u.email::text,c.created_at,c.status,c.outcome,c.reason
    from public.business_account_payment_conflicts c join public.business_accounts a on a.id=c.account_id join public.business_account_payments p on p.id=c.payment_id join auth.users u on u.id=c.actor_id
    where c.business_id=p_business_id order by c.created_at desc;
end;
$$;
revoke all on function public.list_business_account_payment_conflicts(uuid) from public,anon;
grant execute on function public.list_business_account_payment_conflicts(uuid) to authenticated;

create function public.review_business_account_payment_conflict(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_outcome text,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare conflict public.business_account_payment_conflicts; payment public.business_account_payments; register_id uuid;
begin
  if not public.member_has_permission(p_business_id,'operations.review') then raise exception 'Permiso para revisar operaciones requerido' using errcode='42501'; end if;
  if p_outcome not in ('duplicate','two_collections') or char_length(trim(p_reason)) not between 1 and 500 then raise exception 'Resolución del cobro en conflicto inválida'; end if;
  if p_outcome='two_collections' and not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.collect') then raise exception 'Permiso para registrar efectivo requerido' using errcode='42501'; end if;
  select * into conflict from public.business_account_payment_conflicts where business_id=p_business_id and operation_id=p_operation_id and status='pending' for update;
  if not found then raise exception 'El cobro ya fue revisado o no existe'; end if;
  select * into payment from public.business_account_payments where id=conflict.payment_id;
  if p_outcome='two_collections' then
    select r.id into register_id from public.business_cash_registers r where r.business_id=p_business_id and r.status='open';
    if not found then raise exception 'Abre una caja para registrar la segunda entrada de efectivo'; end if;
    perform public.create_business_cash_movement(gen_random_uuid(),p_business_id,register_id,p_device_id,p_actor_id,'in',payment.total_minor_units,'Segundo cobro físico confirmado: '||trim(p_reason),now());
  end if;
  update public.business_account_payment_conflicts set status='resolved',outcome=p_outcome,reason=trim(p_reason),reviewed_by=auth.uid(),reviewed_at=now()
    where business_id=p_business_id and operation_id=p_operation_id;
  insert into public.business_account_payment_conflict_history(operation_id,business_id,outcome,reason,reviewed_by)
    values(p_operation_id,p_business_id,p_outcome,trim(p_reason),auth.uid());
end;
$$;
revoke all on function public.review_business_account_payment_conflict(uuid,uuid,text,uuid,text,text) from public,anon;
grant execute on function public.review_business_account_payment_conflict(uuid,uuid,text,uuid,text,text) to authenticated;

create function public.prevent_refund_with_account_payment_conflict()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.business_account_payment_conflicts c where c.business_id=new.business_id and c.payment_id=new.payment_id and c.status='pending') then
    raise exception 'Este cobro tiene una diferencia entre celulares; resuélvela antes de reembolsar' using errcode='55000';
  end if;
  return new;
end;
$$;
revoke all on function public.prevent_refund_with_account_payment_conflict() from public,anon,authenticated;
create trigger prevent_refund_with_account_payment_conflict before insert on public.business_account_refunds
  for each row execute function public.prevent_refund_with_account_payment_conflict();

create or replace function public.complete_business_unverified_operation(p_business_id uuid,p_operation_id uuid,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare operation public.business_unverified_operations; operation_applied boolean;
begin
  select * into operation from public.business_unverified_operations where business_id=p_business_id and operation_id=p_operation_id and status in ('accepted','corrected') for update;
  if not found or not exists(select 1 from public.business_devices d where d.business_id=p_business_id and d.device_id=operation.device_id and d.status='authorized'
    and operation.actor_id=any(d.authorized_user_ids) and auth.uid()=any(d.authorized_user_ids || array[d.prepared_by])) then
    raise exception 'El celular original debe sincronizar la operación aprobada' using errcode='42501';
  end if;
  operation_applied:=case operation.source
    when 'account' then exists(select 1 from public.business_accounts where business_id=p_business_id and opening_operation_id=p_operation_id)
    when 'item' then exists(select 1 from public.business_account_items where business_id=p_business_id and operation_id=p_operation_id) or exists(select 1 from public.business_account_item_transfers where business_id=p_business_id and operation_id=p_operation_id)
    when 'payment' then exists(select 1 from public.business_account_payments where business_id=p_business_id and operation_id=p_operation_id)
    when 'delivery' then exists(select 1 from public.business_account_items where business_id=p_business_id and delivery_operation_id=p_operation_id) or exists(select 1 from public.business_account_item_service_movements where business_id=p_business_id and operation_id=p_operation_id)
    when 'cancel' then exists(select 1 from public.business_accounts where business_id=p_business_id and cancellation_operation_id=p_operation_id)
    when 'refund' then exists(select 1 from public.business_account_refunds where business_id=p_business_id and operation_id=p_operation_id)
    when 'correction' then exists(select 1 from public.business_payment_corrections where business_id=p_business_id and operation_id=p_operation_id)
    when 'cancel_item' then exists(select 1 from public.business_account_item_cancellations where business_id=p_business_id and operation_id=p_operation_id)
    else exists(select 1 from public.business_cash_movements where business_id=p_business_id and operation_id=p_operation_id)
  end;
  if not coalesce(operation_applied,false) then raise exception 'La operación aprobada aún no tiene efecto en el negocio' using errcode='55000'; end if;
  if char_length(trim(p_reason)) not between 1 and 500 then raise exception 'Indica cómo se aplicó la operación aprobada'; end if;
  update public.business_unverified_operations set status='applied' where business_id=p_business_id and operation_id=p_operation_id;
  insert into public.business_unverified_operation_history(business_id,operation_id,source,decision,reason,reviewed_by,permission)
    values(p_business_id,p_operation_id,operation.source,'applied',trim(p_reason),auth.uid(),case when operation.source in ('account','item','delivery','cancel') then 'orders.write' else 'cash.collect' end);
end;
$$;
revoke all on function public.complete_business_unverified_operation(uuid,uuid,text) from public,anon;
grant execute on function public.complete_business_unverified_operation(uuid,uuid,text) to authenticated;
