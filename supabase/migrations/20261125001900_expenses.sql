create table public.business_expenses (
  operation_id uuid primary key,
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  amount_minor_units text not null check(amount_minor_units ~ '^[1-9][0-9]*$' and char_length(amount_minor_units)<=30),
  description text not null check(char_length(trim(description)) between 1 and 500),
  receipt_path text,
  cash_register_id uuid references public.business_cash_registers(id),
  cash_operation_id uuid unique,
  created_by uuid not null references auth.users(id),
  device_id text not null,
  recorded_at timestamptz not null,
  time_zone_at_operation text not null,
  day_start_at_operation time not null,
  operational_day date not null,
  created_at timestamptz not null default now(),
  constraint business_expense_receipt_path check(receipt_path is null or receipt_path=business_id::text||'/'||operation_id::text),
  constraint business_expense_cash_link check((cash_register_id is null)=(cash_operation_id is null))
);
alter table public.business_expenses enable row level security;
revoke all on public.business_expenses from public,anon,authenticated;
create index business_expenses_business_day_idx on public.business_expenses(business_id,operational_day desc,created_at desc);

drop policy business_files_write on storage.objects;
create policy business_files_write on storage.objects for insert to authenticated
  with check(bucket_id='business-files' and exists(
    select 1 from public.business_members m where m.business_id::text=(storage.foldername(name))[1] and m.user_id=(select auth.uid())
      and (m.can_write or coalesce((m.permissions->>'expenses.write')::boolean,false))
  ));

create trigger stamp_expense_operational_day before insert or update of recorded_at on public.business_expenses
  for each row execute function public.stamp_business_operational_day();

create function public.create_business_expense(
  p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,
  p_amount text,p_description text,p_receipt_path text,p_recorded_at timestamptz,p_register_id uuid,p_cash_operation_id uuid
) returns public.business_expenses language plpgsql security definer set search_path = '' as $$
declare existing public.business_expenses; created public.business_expenses;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'expenses.write') then raise exception 'Permiso para registrar gastos requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses b where b.id=p_business_id and 'gastos'=any(b.enabled_modules)) then raise exception 'Gastos está desactivado' using errcode='55000'; end if;
  if p_amount !~ '^[1-9][0-9]*$' or char_length(p_amount)>30 or char_length(trim(p_description)) not between 1 and 500
    or (p_receipt_path is not null and p_receipt_path<>p_business_id::text||'/'||p_operation_id::text)
    or ((p_register_id is null)<>(p_cash_operation_id is null)) then raise exception 'Gasto inválido'; end if;
  if p_register_id is not null and not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.collect') then raise exception 'Permiso para pagar desde caja requerido' using errcode='42501'; end if;
  select * into existing from public.business_expenses where operation_id=p_operation_id;
  if found then
    if existing.business_id=p_business_id and existing.device_id=p_device_id and existing.amount_minor_units=p_amount
      and existing.description=trim(p_description) and existing.receipt_path is not distinct from p_receipt_path and existing.recorded_at=p_recorded_at
      and existing.cash_register_id is not distinct from p_register_id and existing.cash_operation_id is not distinct from p_cash_operation_id then return existing; end if;
    raise exception 'Identificador de gasto ya usado' using errcode='23505';
  end if;
  if p_register_id is not null then
    perform public.create_business_cash_movement(p_cash_operation_id,p_business_id,p_register_id,p_device_id,p_actor_id,'out',p_amount,'Gasto: '||trim(p_description),p_recorded_at);
  end if;
  insert into public.business_expenses(operation_id,business_id,amount_minor_units,description,receipt_path,cash_register_id,cash_operation_id,created_by,device_id,recorded_at,time_zone_at_operation,day_start_at_operation,operational_day)
    select p_operation_id,p_business_id,p_amount,trim(p_description),p_receipt_path,p_register_id,p_cash_operation_id,p_actor_id,p_device_id,p_recorded_at,b.time_zone,b.operational_day_start,((p_recorded_at at time zone b.time_zone)-b.operational_day_start)::date
    from public.test_businesses b where b.id=p_business_id returning * into created;
  return created;
end;
$$;
revoke all on function public.create_business_expense(uuid,uuid,text,uuid,text,text,text,timestamptz,uuid,uuid) from public,anon;
grant execute on function public.create_business_expense(uuid,uuid,text,uuid,text,text,text,timestamptz,uuid,uuid) to authenticated;

create function public.list_business_expenses(p_business_id uuid)
returns setof public.business_expenses language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'expenses.write') then raise exception 'Permiso para consultar gastos requerido' using errcode='42501'; end if;
  return query select * from public.business_expenses where business_id=p_business_id order by operational_day desc,created_at desc;
end;
$$;
revoke all on function public.list_business_expenses(uuid) from public,anon;
grant execute on function public.list_business_expenses(uuid) to authenticated;
