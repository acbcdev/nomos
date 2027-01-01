-- Payment methods other than cash. They are confirmed by hand and never enter the cash count.
alter table public.test_businesses
  add column payment_methods text[] not null default '{}' check (payment_methods <@ array['nequi','breb','tarjeta']::text[]),
  add column nequi_account text not null default '' check (char_length(nequi_account) <= 60),
  add column breb_key text not null default '' check (char_length(breb_key) <= 60);

alter table public.business_account_payments
  add column method text not null default 'efectivo' check (method in ('efectivo','nequi','breb','tarjeta')),
  add column reference text not null default '' check (char_length(reference) <= 60);

create function public.assert_business_payment_method(p_business_id uuid,p_method text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_method='efectivo' then return; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and p_method=any(payment_methods)) then
    raise exception 'El negocio no tiene activo ese medio de pago' using errcode='22023';
  end if;
end;
$$;
revoke all on function public.assert_business_payment_method(uuid,text) from public,anon,authenticated;

create function public.get_business_payment_settings(p_business_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.business_members m where m.business_id=p_business_id and m.user_id=auth.uid()) then raise exception 'Membresía requerida' using errcode='42501'; end if;
  return (select jsonb_build_object('methods',to_jsonb(payment_methods),'nequi',nequi_account,'breb',breb_key) from public.test_businesses where id=p_business_id);
end;
$$;
revoke all on function public.get_business_payment_settings(uuid) from public,anon;
grant execute on function public.get_business_payment_settings(uuid) to authenticated;

create function public.set_business_payment_settings(p_business_id uuid,p_methods text[],p_nequi text,p_breb text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  update public.test_businesses set payment_methods=p_methods,nequi_account=trim(p_nequi),breb_key=trim(p_breb) where id=p_business_id;
end;
$$;
revoke all on function public.set_business_payment_settings(uuid,text[],text,text) from public,anon;
grant execute on function public.set_business_payment_settings(uuid,text[],text,text) to authenticated;

-- One transaction: the payment is recorded exactly as a cash one and then marked with its method.
create function public.pay_business_account_by_method(
  p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_account_id uuid,p_method text,p_reference text,p_recorded_at timestamptz default now()
) returns public.business_account_payments language plpgsql security definer set search_path = '' as $$
declare paid public.business_account_payments; total numeric;
begin
  perform public.assert_business_payment_method(p_business_id,p_method);
  select * into paid from public.business_account_payments where operation_id=p_operation_id and business_id=p_business_id;
  if found then return paid; end if;
  select coalesce(sum(line_total_minor_units::numeric),0) into total from public.business_account_items where account_id=p_account_id;
  paid:=public.pay_business_account(p_operation_id,p_business_id,p_device_id,p_actor_id,p_account_id,total::text,p_recorded_at);
  update public.business_account_payments set method=p_method,reference=trim(p_reference) where id=paid.id returning * into paid;
  return paid;
end;
$$;
revoke all on function public.pay_business_account_by_method(uuid,uuid,text,uuid,uuid,text,text,timestamptz) from public,anon;
grant execute on function public.pay_business_account_by_method(uuid,uuid,text,uuid,uuid,text,text,timestamptz) to authenticated;


create or replace function public.business_cash_effective_refunds(p_register_id uuid)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(r.amount_minor_units::numeric),0)
  from public.business_account_refunds r
  where r.register_id=p_register_id
    and exists(select 1 from public.business_account_payments p where p.id=r.payment_id and p.method='efectivo')
    and not exists(
    select 1 from public.business_refund_reviews review
    where review.payment_id=r.payment_id and review.outcome='duplicate' and review.duplicate_refund_id=r.id
  );
$$;

create or replace function public.get_business_cash_summary(p_business_id uuid,p_device_id text,p_actor_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare register public.business_cash_registers; expected numeric; doubtful boolean; refund_pending boolean; result jsonb;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.open') and not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.collect') then raise exception 'Permiso de caja requerido' using errcode='42501'; end if;
  select * into register from public.business_cash_registers where business_id=p_business_id and status='open';
  if not found then return null; end if;
  select register.opening_amount_minor_units::numeric
    + coalesce((select sum(p.total_minor_units::numeric) from public.business_account_payments p where p.register_id=register.id and p.method='efectivo'),0)
    - public.business_cash_effective_refunds(register.id)
    + coalesce((select sum(case when m.direction='in' then m.amount_minor_units::numeric else -m.amount_minor_units::numeric end) from public.business_cash_movements m where m.register_id=register.id),0)
    into expected;
  select exists(
    select 1 from public.business_account_payments p where p.register_id=register.id and p.time_reviewed_at is null and (abs(extract(epoch from p.recorded_at-p.created_at))>300 or p.recorded_at<register.opened_at-interval '5 minutes')
    union all select 1 from public.business_cash_movements m where m.register_id=register.id and m.time_reviewed_at is null and (abs(extract(epoch from m.recorded_at-m.created_at))>300 or m.recorded_at<register.opened_at-interval '5 minutes')
    union all select 1 from public.business_account_refunds r where r.register_id=register.id and r.time_reviewed_at is null and (abs(extract(epoch from r.recorded_at-r.created_at))>300 or r.recorded_at<register.opened_at-interval '5 minutes')
    union all select 1 from public.business_payment_corrections c join public.business_account_payments p on p.id=c.payment_id where p.register_id=register.id and c.time_reviewed_at is null and (abs(extract(epoch from c.recorded_at-c.created_at))>300 or c.recorded_at<register.opened_at-interval '5 minutes')
    union all select 1 from public.business_account_item_cancellations c join public.business_account_items i on i.id=c.item_id join public.business_accounts a on a.id=i.account_id where a.register_id=register.id and c.time_reviewed_at is null and (abs(extract(epoch from c.recorded_at-c.created_at))>300 or c.recorded_at<register.opened_at-interval '5 minutes')
  ) into doubtful;
  refund_pending:=public.has_business_refund_review_pending(p_business_id,register.id);
  select jsonb_build_object('register',to_jsonb(register),'expected_amount_minor_units',expected::text,'time_review_pending',doubtful,'refund_review_pending',refund_pending,
    'collected_by_method',coalesce((select jsonb_object_agg(x.method,x.amount) from (
      select p.method,sum(p.total_minor_units::numeric)::text as amount from public.business_account_payments p where p.register_id=register.id and p.method<>'efectivo' group by p.method
    ) x),'{}'::jsonb),
    'participants',coalesce((select jsonb_agg(jsonb_build_object('device_id',p.device_id,'finished_at',p.finished_at,'name',d.name,'status',d.status) order by d.name)
      from public.business_cash_participants p left join public.business_devices d on d.business_id=register.business_id and d.device_id=p.device_id where p.register_id=register.id),'[]'::jsonb),
    'movements',coalesce((select jsonb_agg(to_jsonb(m)||jsonb_build_object('actor',u.email) order by m.created_at)
      from public.business_cash_movements m join auth.users u on u.id=m.created_by where m.register_id=register.id),'[]'::jsonb)) into result;
  return result;
end;
$$;

create or replace function public.close_business_cash(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_counted_amount text,p_lost_device_reason text default null)
returns public.business_cash_registers language plpgsql security definer set search_path = '' as $$
declare register public.business_cash_registers; expected numeric; active_count integer; finished_count integer; lost_devices text[];
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.open') then raise exception 'Permiso para cerrar caja requerido' using errcode='42501'; end if;
  if p_counted_amount !~ '^(0|[1-9][0-9]*)$' or char_length(p_counted_amount)>30 then raise exception 'Efectivo contado inválido'; end if;
  select * into register from public.business_cash_registers where business_id=p_business_id and status='open' for update;
  if not found then
    select * into register from public.business_cash_registers where closing_operation_id=p_operation_id;
    if found and register.business_id=p_business_id and register.counted_amount_minor_units=p_counted_amount and register.closure_review_reason is not distinct from nullif(trim(p_lost_device_reason),'') then return register; end if;
    raise exception 'No hay caja abierta';
  end if;
  select count(*) filter(where d.status is distinct from 'lost'),count(*) filter(where d.status is distinct from 'lost' and p.finished_at is not null),
    coalesce(array_agg(p.device_id order by p.device_id) filter(where d.status='lost'),'{}')
    into active_count,finished_count,lost_devices
    from public.business_cash_participants p left join public.business_devices d on d.business_id=p_business_id and d.device_id=p.device_id
    where p.register_id=register.id;
  if active_count=0 and cardinality(lost_devices)=0 then raise exception 'La caja no tiene celulares participantes'; end if;
  if finished_count<>active_count then raise exception 'El cierre espera a que los celulares vigentes terminen y sincronicen'; end if;
  if cardinality(lost_devices)>0 and char_length(trim(coalesce(p_lost_device_reason,''))) not between 1 and 500 then raise exception 'Justifica el cierre con celulares perdidos'; end if;
  if public.has_business_refund_review_pending(p_business_id,register.id) then raise exception 'Hay reembolsos de varios celulares pendientes de conciliación' using errcode='55000'; end if;
  select (register.opening_amount_minor_units::numeric
    + coalesce((select sum(p.total_minor_units::numeric) from public.business_account_payments p where p.register_id=register.id and p.method='efectivo'),0)
    - public.business_cash_effective_refunds(register.id)
    + coalesce((select sum(case when m.direction='in' then m.amount_minor_units::numeric else -m.amount_minor_units::numeric end) from public.business_cash_movements m where m.register_id=register.id),0)) into expected;
  update public.business_cash_registers set status='closed',closed_at=now(),closed_by=p_actor_id,closing_operation_id=p_operation_id,
    expected_amount_minor_units=expected::text,counted_amount_minor_units=p_counted_amount,difference_minor_units=(p_counted_amount::numeric-expected)::text,
    review_status=case when cardinality(lost_devices)>0 then 'pending' else 'complete' end,unresolved_device_ids=lost_devices,
    closure_review_reason=case when cardinality(lost_devices)>0 then trim(p_lost_device_reason) else null end
    where id=register.id returning * into register;
  update public.test_businesses set configuration_revision=configuration_revision+1 where id=p_business_id;
  return register;
end;
$$;

-- Tickets of direct sales charged in the open cash shift, newest first.
create function public.list_business_direct_sales(p_business_id uuid)
returns table(id uuid,paid_at timestamptz,summary text,method text,total_minor_units text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.business_members m where m.business_id=p_business_id and m.user_id=auth.uid()) then raise exception 'Membresía requerida' using errcode='42501'; end if;
  return query select a.id,p.created_at,
    (select string_agg(case when i.quantity>1 then i.quantity||' × ' else '' end||i.product_name,', ' order by i.created_at) from public.business_account_items i where i.account_id=a.id),
    p.method,p.total_minor_units
  from public.business_accounts a
  join public.business_account_payments p on p.account_id=a.id
  join public.business_cash_registers r on r.id=p.register_id and r.status='open'
  -- A direct sale is the account opened with this name by "Venta directa".
  where a.business_id=p_business_id and a.name='Venta directa'
  order by p.created_at desc;
end;
$$;
revoke all on function public.list_business_direct_sales(uuid) from public,anon;
grant execute on function public.list_business_direct_sales(uuid) to authenticated;
