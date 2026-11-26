create table public.business_refund_reviews (
  payment_id uuid primary key references public.business_account_payments(id),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  outcome text not null check(outcome in ('duplicate','two_returns')),
  duplicate_refund_id uuid references public.business_account_refunds(id),
  reason text not null check(char_length(trim(reason)) between 1 and 500),
  reviewed_by uuid not null references auth.users(id),
  reviewed_at timestamptz not null default now(),
  check((outcome='duplicate')=(duplicate_refund_id is not null))
);
alter table public.business_refund_reviews enable row level security;
revoke all on public.business_refund_reviews from public,anon,authenticated;

create table public.business_refund_review_history (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.business_account_payments(id),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  outcome text not null check(outcome in ('duplicate','two_returns')),
  duplicate_refund_id uuid references public.business_account_refunds(id),
  reason text not null check(char_length(trim(reason)) between 1 and 500),
  reviewed_by uuid not null references auth.users(id),
  permission text not null default 'operations.review' check(permission='operations.review'),
  reviewed_at timestamptz not null default now(),
  check((outcome='duplicate')=(duplicate_refund_id is not null))
);
alter table public.business_refund_review_history enable row level security;
revoke all on public.business_refund_review_history from public,anon,authenticated;

create function public.list_business_refund_review_queue(p_business_id uuid)
returns table(payment_id uuid,account_name text,refunds jsonb,outcome text,reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'operations.review') then raise exception 'Permiso para revisar operaciones requerido' using errcode='42501'; end if;
  return query
  select p.id,a.name,coalesce(jsonb_agg(jsonb_build_object('operation_id',r.operation_id,'refund_id',r.id,
      'amount_minor_units',r.amount_minor_units,'reason',r.reason,'device_id',r.device_id,'actor',u.email,
      'recorded_at',r.recorded_at,'received_at',r.created_at,'excluded_as_duplicate',review.duplicate_refund_id=r.id)
      order by r.created_at),'[]'::jsonb),review.outcome,review.reason
  from public.business_account_payments p
    join public.business_accounts a on a.id=p.account_id
    join public.business_account_refunds r on r.payment_id=p.id
    join auth.users u on u.id=r.created_by
    left join public.business_refund_reviews review on review.payment_id=p.id
  where p.business_id=p_business_id
  group by p.id,a.name,review.payment_id,review.outcome,review.reason,review.reviewed_at
  having count(distinct r.device_id)>1 and (review.payment_id is null or exists(
    select 1 from public.business_account_refunds later where later.payment_id=p.id and later.created_at>review.reviewed_at
  ));
end;
$$;
revoke all on function public.list_business_refund_review_queue(uuid) from public,anon;
grant execute on function public.list_business_refund_review_queue(uuid) to authenticated;

create function public.review_business_refund_conflict(
  p_business_id uuid,p_payment_id uuid,p_outcome text,p_duplicate_operation_id uuid,p_reason text
) returns void language plpgsql security definer set search_path = '' as $$
declare duplicate_id uuid; reviewed_by uuid;
begin
  if not public.member_has_permission(p_business_id,'operations.review') then raise exception 'Permiso para revisar operaciones requerido' using errcode='42501'; end if;
  if not public.member_has_permission(p_business_id,'cash.collect') then raise exception 'Permiso para conciliar reembolsos requerido' using errcode='42501'; end if;
  if p_outcome not in ('duplicate','two_returns') or char_length(trim(p_reason)) not between 1 and 500 then raise exception 'Decisión de reembolso inválida'; end if;
  if p_outcome='duplicate' then
    select id into duplicate_id from public.business_account_refunds
    where business_id=p_business_id and payment_id=p_payment_id and operation_id=p_duplicate_operation_id for update;
    if not found then raise exception 'El reembolso señalado como duplicado no pertenece a este cobro'; end if;
  elsif p_duplicate_operation_id is not null then raise exception 'Dos devoluciones físicas no pueden señalar un duplicado';
  end if;
  if (select count(distinct device_id) from public.business_account_refunds where business_id=p_business_id and payment_id=p_payment_id)<2 then
    raise exception 'Este cobro no tiene reembolsos de más de un celular';
  end if;
  reviewed_by:=auth.uid();
  insert into public.business_refund_review_history(payment_id,business_id,outcome,duplicate_refund_id,reason,reviewed_by)
    values(p_payment_id,p_business_id,p_outcome,duplicate_id,trim(p_reason),reviewed_by);
  insert into public.business_refund_reviews(payment_id,business_id,outcome,duplicate_refund_id,reason,reviewed_by)
    values(p_payment_id,p_business_id,p_outcome,duplicate_id,trim(p_reason),reviewed_by)
  on conflict(payment_id) do update set business_id=excluded.business_id,outcome=excluded.outcome,
    duplicate_refund_id=excluded.duplicate_refund_id,reason=excluded.reason,reviewed_by=excluded.reviewed_by,reviewed_at=now();
end;
$$;
revoke all on function public.review_business_refund_conflict(uuid,uuid,text,uuid,text) from public,anon;
grant execute on function public.review_business_refund_conflict(uuid,uuid,text,uuid,text) to authenticated;

create function public.list_business_refund_review_history(p_business_id uuid)
returns table(payment_id uuid,outcome text,duplicate_refund_id uuid,reason text,reviewed_by text,permission text,reviewed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'operations.review') then raise exception 'Permiso para revisar operaciones requerido' using errcode='42501'; end if;
  return query select h.payment_id,h.outcome,h.duplicate_refund_id,h.reason,u.email::text,h.permission,h.reviewed_at
    from public.business_refund_review_history h join auth.users u on u.id=h.reviewed_by
    where h.business_id=p_business_id order by h.reviewed_at desc;
end;
$$;
revoke all on function public.list_business_refund_review_history(uuid) from public,anon;
grant execute on function public.list_business_refund_review_history(uuid) to authenticated;

alter table public.business_cash_registers
  add column review_status text not null default 'complete' check(review_status in ('complete','pending','resolved')),
  add column unresolved_device_ids text[] not null default '{}',
  add column closure_review_reason text;

create table public.business_cash_review_history (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  register_id uuid not null references public.business_cash_registers(id),
  outcome text not null check(outcome='irrecoverable'),
  reason text not null check(char_length(trim(reason)) between 1 and 500),
  reviewed_by uuid not null references auth.users(id),
  permission text not null default 'operations.review' check(permission='operations.review'),
  reviewed_at timestamptz not null default now()
);
alter table public.business_cash_review_history enable row level security;
revoke all on public.business_cash_review_history from public,anon,authenticated;

create or replace function public.invalidate_business_refund_review()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.business_account_refunds r where r.payment_id=new.payment_id and r.device_id<>new.device_id) then
    delete from public.business_refund_reviews where payment_id=new.payment_id;
  end if;
  return new;
end;
$$;
revoke all on function public.invalidate_business_refund_review() from public,anon,authenticated;
create trigger invalidate_business_refund_review after insert on public.business_account_refunds
  for each row execute function public.invalidate_business_refund_review();

create function public.business_cash_effective_refunds(p_register_id uuid)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(r.amount_minor_units::numeric),0)
  from public.business_account_refunds r
  where r.register_id=p_register_id and not exists(
    select 1 from public.business_refund_reviews review
    where review.payment_id=r.payment_id and review.outcome='duplicate' and review.duplicate_refund_id=r.id
  );
$$;
revoke all on function public.business_cash_effective_refunds(uuid) from public,anon,authenticated;

create or replace function public.has_business_refund_review_pending(p_business_id uuid,p_register_id uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.business_account_payments p join public.business_account_refunds r on r.payment_id=p.id
    left join public.business_refund_reviews review on review.payment_id=p.id
    where p.business_id=p_business_id and (p_register_id is null or p.register_id=p_register_id)
    group by p.id,review.payment_id,review.reviewed_at
    having count(distinct r.device_id)>1 and (review.payment_id is null or exists(
      select 1 from public.business_account_refunds later where later.payment_id=p.id and later.created_at>review.reviewed_at
    ))
  );
$$;
revoke all on function public.has_business_refund_review_pending(uuid,uuid) from public,anon,authenticated;

create or replace function public.get_business_cash_summary(p_business_id uuid,p_device_id text,p_actor_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare register public.business_cash_registers; expected numeric; doubtful boolean; refund_pending boolean; result jsonb;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.open') and not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.collect') then raise exception 'Permiso de caja requerido' using errcode='42501'; end if;
  select * into register from public.business_cash_registers where business_id=p_business_id and status='open';
  if not found then return null; end if;
  select register.opening_amount_minor_units::numeric
    + coalesce((select sum(p.total_minor_units::numeric) from public.business_account_payments p where p.register_id=register.id),0)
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
    'participants',coalesce((select jsonb_agg(jsonb_build_object('device_id',p.device_id,'finished_at',p.finished_at,'name',d.name,'status',d.status) order by d.name)
      from public.business_cash_participants p left join public.business_devices d on d.business_id=register.business_id and d.device_id=p.device_id where p.register_id=register.id),'[]'::jsonb),
    'movements',coalesce((select jsonb_agg(to_jsonb(m)||jsonb_build_object('actor',u.email) order by m.created_at)
      from public.business_cash_movements m join auth.users u on u.id=m.created_by where m.register_id=register.id),'[]'::jsonb)) into result;
  return result;
end;
$$;
revoke all on function public.get_business_cash_summary(uuid,text,uuid) from public,anon;
grant execute on function public.get_business_cash_summary(uuid,text,uuid) to authenticated;

drop function public.close_business_cash(uuid,uuid,text,uuid,text);
create function public.close_business_cash(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_counted_amount text,p_lost_device_reason text default null)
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
    + coalesce((select sum(p.total_minor_units::numeric) from public.business_account_payments p where p.register_id=register.id),0)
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
revoke all on function public.close_business_cash(uuid,uuid,text,uuid,text,text) from public,anon;
grant execute on function public.close_business_cash(uuid,uuid,text,uuid,text,text) to authenticated;

create function public.list_business_pending_cash_reviews(p_business_id uuid)
returns table(register_id uuid,closed_at timestamptz,expected_amount_minor_units text,counted_amount_minor_units text,difference_minor_units text,unresolved_device_ids text[],reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'operations.review') and not public.member_has_permission(p_business_id,'cash.open') then raise exception 'Permiso para consultar cierres requerido' using errcode='42501'; end if;
  return query select c.id,c.closed_at,c.expected_amount_minor_units,c.counted_amount_minor_units,c.difference_minor_units,c.unresolved_device_ids,c.closure_review_reason
    from public.business_cash_registers c where c.business_id=p_business_id and c.review_status='pending' order by c.closed_at;
end;
$$;
revoke all on function public.list_business_pending_cash_reviews(uuid) from public,anon;
grant execute on function public.list_business_pending_cash_reviews(uuid) to authenticated;

create function public.resolve_business_cash_review(p_business_id uuid,p_register_id uuid,p_outcome text,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare current_register public.business_cash_registers;
begin
  if not public.member_has_permission(p_business_id,'operations.review') then raise exception 'Permiso para revisar operaciones requerido' using errcode='42501'; end if;
  if p_outcome<>'irrecoverable' or char_length(trim(p_reason)) not between 1 and 500 then raise exception 'Resolución de caja inválida'; end if;
  select * into current_register from public.business_cash_registers where id=p_register_id and business_id=p_business_id and review_status='pending' for update;
  if not found then raise exception 'El cierre no tiene revisión pendiente'; end if;
  if exists(select 1 from public.business_devices d where d.business_id=p_business_id and d.device_id=any(current_register.unresolved_device_ids) and d.status<>'lost') then
    raise exception 'El celular reapareció: sus operaciones requieren revisión antes de cerrar el caso';
  end if;
  insert into public.business_cash_review_history(business_id,register_id,outcome,reason,reviewed_by)
    values(p_business_id,p_register_id,p_outcome,trim(p_reason),auth.uid());
  update public.business_cash_registers set review_status='resolved' where id=p_register_id;
end;
$$;
revoke all on function public.resolve_business_cash_review(uuid,uuid,text,text) from public,anon;
grant execute on function public.resolve_business_cash_review(uuid,uuid,text,text) to authenticated;

create function public.list_business_cash_review_history(p_business_id uuid)
returns table(register_id uuid,outcome text,reason text,reviewed_by text,permission text,reviewed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'operations.review') then raise exception 'Permiso para revisar operaciones requerido' using errcode='42501'; end if;
  return query select h.register_id,h.outcome,h.reason,u.email::text,h.permission,h.reviewed_at
    from public.business_cash_review_history h join auth.users u on u.id=h.reviewed_by
    where h.business_id=p_business_id order by h.reviewed_at desc;
end;
$$;
revoke all on function public.list_business_cash_review_history(uuid) from public,anon;
grant execute on function public.list_business_cash_review_history(uuid) to authenticated;

create or replace function public.prevent_close_with_time_review()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status='open' and new.status='closed' and public.has_business_time_review_pending(new.business_id) then
    raise exception 'Hay horas dudosas pendientes de revisar' using errcode='55000';
  end if;
  if old.status='open' and new.status='closed' and public.has_business_refund_review_pending(new.business_id,new.id) then
    raise exception 'Hay reembolsos de varios celulares pendientes de conciliación' using errcode='55000';
  end if;
  return new;
end;
$$;

create function public.reopen_cash_reviews_when_device_returns()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status='authorized' then
    update public.business_cash_registers set review_status='pending'
    where business_id=new.business_id and new.device_id=any(unresolved_device_ids) and review_status='resolved';
  end if;
  return new;
end;
$$;
revoke all on function public.reopen_cash_reviews_when_device_returns() from public,anon,authenticated;
create trigger reopen_cash_reviews_after_device_return after insert on public.business_devices
  for each row execute function public.reopen_cash_reviews_when_device_returns();
