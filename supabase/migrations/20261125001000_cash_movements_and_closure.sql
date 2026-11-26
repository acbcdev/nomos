alter table public.business_cash_registers
  add column closed_by uuid references auth.users(id),
  add column closing_operation_id uuid unique,
  add column expected_amount_minor_units text,
  add column counted_amount_minor_units text,
  add column difference_minor_units text;

alter table public.business_account_payments
  add column device_id text not null default 'unknown',
  add column recorded_at timestamptz not null default now(),
  add column time_reviewed_at timestamptz;

create table public.business_cash_participants (
  register_id uuid not null references public.business_cash_registers(id) on delete cascade,
  device_id text not null,
  finished_at timestamptz,
  finished_by uuid references auth.users(id),
  primary key(register_id,device_id)
);
alter table public.business_cash_participants enable row level security;
revoke all on public.business_cash_participants from public,anon,authenticated;

create table public.business_cash_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  register_id uuid not null references public.business_cash_registers(id),
  operation_id uuid not null unique,
  direction text not null check(direction in ('in','out')),
  amount_minor_units text not null check(amount_minor_units ~ '^[1-9][0-9]*$' and char_length(amount_minor_units)<=30),
  reason text not null check(char_length(trim(reason)) between 1 and 500),
  created_by uuid not null references auth.users(id),
  device_id text not null,
  recorded_at timestamptz not null,
  created_at timestamptz not null default now(),
  time_reviewed_at timestamptz
);
alter table public.business_cash_movements add column permission text not null default 'cash.collect' check(permission='cash.collect');
alter table public.business_cash_movements enable row level security;
revoke all on public.business_cash_movements from public,anon,authenticated;
create index business_cash_movements_register_idx on public.business_cash_movements(register_id,created_at);

create function public.require_active_cash_participant()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.business_cash_participants where register_id=new.register_id and device_id=new.device_id and finished_at is null) then
    raise exception 'Este celular no puede registrar más movimientos en la caja';
  end if;
  return new;
end;
$$;
revoke all on function public.require_active_cash_participant() from public,anon,authenticated;
create trigger active_refund_cash_participant before insert on public.business_account_refunds
  for each row execute function public.require_active_cash_participant();

alter table public.business_account_refunds add column time_reviewed_at timestamptz;
alter table public.business_payment_corrections add column time_reviewed_at timestamptz;
alter table public.business_account_item_cancellations add column time_reviewed_at timestamptz;

create or replace function public.open_business_cash(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_opening_amount text,p_participating_device_ids text[])
returns public.business_cash_registers language plpgsql security definer set search_path = '' as $$
declare existing public.business_cash_registers; created public.business_cash_registers;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.open') then raise exception 'Permiso de apertura de caja requerido' using errcode='42501'; end if;
  if p_opening_amount !~ '^(0|[1-9][0-9]*)$' or char_length(p_opening_amount)>30 then raise exception 'Fondo inicial inválido'; end if;
  if cardinality(p_participating_device_ids)=0 or exists(select 1 from unnest(p_participating_device_ids) d where not exists(
    select 1 from public.business_devices x where x.business_id=p_business_id and x.device_id=d and x.status='authorized' and x.expires_at>now()
      and exists(select 1 from unnest(x.authorized_user_ids) actor where x.authorization_snapshot #>> array['members',actor::text,'cash.collect']='true')
  )) then raise exception 'Todos los celulares deben estar vigentes y autorizados para cobrar'; end if;
  select * into existing from public.business_cash_registers where opening_operation_id=p_operation_id;
  if found then
    if existing.business_id=p_business_id and existing.opening_amount_minor_units=p_opening_amount and existing.participating_device_ids=p_participating_device_ids then return existing; end if;
    raise exception 'Identificador de apertura ya usado' using errcode='23505';
  end if;
  insert into public.business_cash_registers(business_id,opening_operation_id,opening_amount_minor_units,participating_device_ids,opened_by)
    values(p_business_id,p_operation_id,p_opening_amount,p_participating_device_ids,p_actor_id) returning * into created;
  insert into public.business_cash_participants(register_id,device_id) select created.id,device_id from unnest(p_participating_device_ids) device_id;
  update public.test_businesses set configuration_revision=configuration_revision+1 where id=p_business_id;
  return created;
end;
$$;

create function public.finish_business_cash_participation(p_register_id uuid,p_device_id text,p_actor_id uuid)
returns public.business_cash_participants language plpgsql security definer set search_path = '' as $$
declare participant public.business_cash_participants; register public.business_cash_registers;
begin
  select * into register from public.business_cash_registers where id=p_register_id and status='open';
  if not found then raise exception 'La caja no está abierta'; end if;
  if not public.device_actor_has_permission(register.business_id,p_device_id,p_actor_id,'cash.collect') then raise exception 'Permiso de caja requerido' using errcode='42501'; end if;
  select * into participant from public.business_cash_participants where register_id=p_register_id and device_id=p_device_id for update;
  if not found then raise exception 'Este celular no participa en la caja'; end if;
  if participant.finished_at is null then
    update public.business_cash_participants set finished_at=now(),finished_by=p_actor_id where register_id=p_register_id and device_id=p_device_id returning * into participant;
  end if;
  return participant;
end;
$$;
revoke all on function public.finish_business_cash_participation(uuid,text,uuid) from public,anon;
grant execute on function public.finish_business_cash_participation(uuid,text,uuid) to authenticated;

create function public.create_business_cash_movement(p_operation_id uuid,p_business_id uuid,p_register_id uuid,p_device_id text,p_actor_id uuid,p_direction text,p_amount text,p_reason text,p_recorded_at timestamptz default now())
returns public.business_cash_movements language plpgsql security definer set search_path = '' as $$
declare existing public.business_cash_movements; register public.business_cash_registers; created public.business_cash_movements;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.collect') then raise exception 'Permiso para registrar movimientos de caja requerido' using errcode='42501'; end if;
  if p_direction not in ('in','out') or p_amount !~ '^[1-9][0-9]*$' or char_length(p_amount)>30 or char_length(trim(p_reason)) not between 1 and 500 then raise exception 'Movimiento de caja inválido'; end if;
  select * into existing from public.business_cash_movements where operation_id=p_operation_id;
  if found then
    if existing.business_id=p_business_id and existing.register_id=p_register_id and existing.device_id=p_device_id and existing.direction=p_direction and existing.amount_minor_units=p_amount and existing.reason=trim(p_reason) and existing.recorded_at=p_recorded_at then return existing; end if;
    raise exception 'Identificador de movimiento ya usado' using errcode='23505';
  end if;
  select * into register from public.business_cash_registers where id=p_register_id and business_id=p_business_id and status='open' for update;
  if not found then raise exception 'La caja ya está cerrada'; end if;
  if not exists(select 1 from public.business_cash_participants where register_id=p_register_id and device_id=p_device_id and finished_at is null) then raise exception 'Este celular no puede registrar más movimientos en la caja'; end if;
  insert into public.business_cash_movements(business_id,register_id,operation_id,direction,amount_minor_units,reason,created_by,device_id,recorded_at)
    values(p_business_id,p_register_id,p_operation_id,p_direction,p_amount,trim(p_reason),p_actor_id,p_device_id,p_recorded_at) returning * into created;
  return created;
end;
$$;
revoke all on function public.create_business_cash_movement(uuid,uuid,uuid,text,uuid,text,text,text,timestamptz) from public,anon;
grant execute on function public.create_business_cash_movement(uuid,uuid,uuid,text,uuid,text,text,text,timestamptz) to authenticated;

create function public.get_business_cash_summary(p_business_id uuid,p_device_id text,p_actor_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare register public.business_cash_registers; expected numeric; doubtful boolean; result jsonb;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.open') and not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.collect') then raise exception 'Permiso de caja requerido' using errcode='42501'; end if;
  select * into register from public.business_cash_registers where business_id=p_business_id and status='open';
  if not found then return null; end if;
  select register.opening_amount_minor_units::numeric
    + coalesce((select sum(p.total_minor_units::numeric) from public.business_account_payments p where p.register_id=register.id),0)
    - coalesce((select sum(r.amount_minor_units::numeric) from public.business_account_refunds r where r.register_id=register.id),0)
    + coalesce((select sum(case when m.direction='in' then m.amount_minor_units::numeric else -m.amount_minor_units::numeric end) from public.business_cash_movements m where m.register_id=register.id),0)
    into expected;
  select exists(
    select 1 from public.business_account_payments p where p.register_id=register.id and p.time_reviewed_at is null and (abs(extract(epoch from p.recorded_at-p.created_at))>300 or p.recorded_at<register.opened_at-interval '5 minutes')
    union all select 1 from public.business_cash_movements m where m.register_id=register.id and m.time_reviewed_at is null and (abs(extract(epoch from m.recorded_at-m.created_at))>300 or m.recorded_at<register.opened_at-interval '5 minutes')
    union all select 1 from public.business_account_refunds r where r.register_id=register.id and r.time_reviewed_at is null and (abs(extract(epoch from r.recorded_at-r.created_at))>300 or r.recorded_at<register.opened_at-interval '5 minutes')
    union all select 1 from public.business_payment_corrections c join public.business_account_payments p on p.id=c.payment_id where p.register_id=register.id and c.time_reviewed_at is null and (abs(extract(epoch from c.recorded_at-c.created_at))>300 or c.recorded_at<register.opened_at-interval '5 minutes')
    union all select 1 from public.business_account_item_cancellations c join public.business_account_items i on i.id=c.item_id join public.business_accounts a on a.id=i.account_id where a.register_id=register.id and c.time_reviewed_at is null and (abs(extract(epoch from c.recorded_at-c.created_at))>300 or c.recorded_at<register.opened_at-interval '5 minutes')
  ) into doubtful;
  select jsonb_build_object('register',to_jsonb(register),'expected_amount_minor_units',expected::text,'time_review_pending',doubtful,
    'participants',coalesce((select jsonb_agg(jsonb_build_object('device_id',p.device_id,'finished_at',p.finished_at,'name',d.name) order by d.name)
      from public.business_cash_participants p left join public.business_devices d on d.business_id=register.business_id and d.device_id=p.device_id where p.register_id=register.id),'[]'::jsonb),
    'movements',coalesce((select jsonb_agg(to_jsonb(m)||jsonb_build_object('actor',u.email) order by m.created_at)
      from public.business_cash_movements m join auth.users u on u.id=m.created_by where m.register_id=register.id),'[]'::jsonb)) into result;
  return result;
end;
$$;
revoke all on function public.get_business_cash_summary(uuid,text,uuid) from public,anon;
grant execute on function public.get_business_cash_summary(uuid,text,uuid) to authenticated;

create function public.close_business_cash(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_counted_amount text)
returns public.business_cash_registers language plpgsql security definer set search_path = '' as $$
declare register public.business_cash_registers; expected numeric; participant_count integer; finished_count integer;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.open') then raise exception 'Permiso para cerrar caja requerido' using errcode='42501'; end if;
  if p_counted_amount !~ '^(0|[1-9][0-9]*)$' or char_length(p_counted_amount)>30 then raise exception 'Efectivo contado inválido'; end if;
  select * into register from public.business_cash_registers where business_id=p_business_id and status='open' for update;
  if not found then
    select * into register from public.business_cash_registers where closing_operation_id=p_operation_id;
    if found and register.business_id=p_business_id and register.counted_amount_minor_units=p_counted_amount then return register; end if;
    raise exception 'No hay caja abierta';
  end if;
  select count(*),count(*) filter(where finished_at is not null) into participant_count,finished_count from public.business_cash_participants where register_id=register.id;
  if participant_count=0 or finished_count<>participant_count then raise exception 'El cierre espera a que todos los celulares participantes terminen y sincronicen'; end if;
  select (register.opening_amount_minor_units::numeric
    + coalesce((select sum(p.total_minor_units::numeric) from public.business_account_payments p where p.register_id=register.id),0)
    - coalesce((select sum(r.amount_minor_units::numeric) from public.business_account_refunds r where r.register_id=register.id),0)
    + coalesce((select sum(case when m.direction='in' then m.amount_minor_units::numeric else -m.amount_minor_units::numeric end) from public.business_cash_movements m where m.register_id=register.id),0)) into expected;
  if exists(select 1 from public.business_account_payments p where p.register_id=register.id and p.time_reviewed_at is null and (abs(extract(epoch from p.recorded_at-p.created_at))>300 or p.recorded_at<register.opened_at-interval '5 minutes')
    union all select 1 from public.business_cash_movements m where m.register_id=register.id and m.time_reviewed_at is null and (abs(extract(epoch from m.recorded_at-m.created_at))>300 or m.recorded_at<register.opened_at-interval '5 minutes')
    union all select 1 from public.business_account_refunds r where r.register_id=register.id and r.time_reviewed_at is null and (abs(extract(epoch from r.recorded_at-r.created_at))>300 or r.recorded_at<register.opened_at-interval '5 minutes')
    union all select 1 from public.business_payment_corrections c join public.business_account_payments p on p.id=c.payment_id where p.register_id=register.id and c.time_reviewed_at is null and (abs(extract(epoch from c.recorded_at-c.created_at))>300 or c.recorded_at<register.opened_at-interval '5 minutes')
    union all select 1 from public.business_account_item_cancellations c join public.business_account_items i on i.id=c.item_id join public.business_accounts a on a.id=i.account_id where a.register_id=register.id and c.time_reviewed_at is null and (abs(extract(epoch from c.recorded_at-c.created_at))>300 or c.recorded_at<register.opened_at-interval '5 minutes')) then
    raise exception 'Hay horas dudosas pendientes de revisar';
  end if;
  update public.business_cash_registers set status='closed',closed_at=now(),closed_by=p_actor_id,closing_operation_id=p_operation_id,
    expected_amount_minor_units=expected::text,counted_amount_minor_units=p_counted_amount,difference_minor_units=(p_counted_amount::numeric-expected)::text
    where id=register.id returning * into register;
  update public.test_businesses set configuration_revision=configuration_revision+1 where id=p_business_id;
  return register;
end;
$$;
revoke all on function public.close_business_cash(uuid,uuid,text,uuid,text) from public,anon;
grant execute on function public.close_business_cash(uuid,uuid,text,uuid,text) to authenticated;

drop function public.pay_business_account(uuid,uuid,text,uuid,uuid,text);
create function public.pay_business_account(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_account_id uuid,p_received text,p_recorded_at timestamptz default now())
returns public.business_account_payments language plpgsql security definer set search_path = '' as $$
declare account public.business_accounts; current_register public.business_cash_registers; existing public.business_account_payments; total numeric; change numeric; created public.business_account_payments;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.collect') then raise exception 'Permiso para cobrar requerido' using errcode='42501'; end if;
  if p_received !~ '^(0|[1-9][0-9]*)$' or char_length(p_received)>30 then raise exception 'Efectivo recibido inválido'; end if;
  select * into existing from public.business_account_payments where operation_id=p_operation_id;
  if found then
    if existing.business_id=p_business_id and existing.account_id=p_account_id and existing.device_id=p_device_id and existing.received_minor_units=p_received and existing.recorded_at=p_recorded_at then return existing; end if;
    raise exception 'Identificador de cobro ya usado' using errcode='23505';
  end if;
  select * into account from public.business_accounts where id=p_account_id and business_id=p_business_id and status='open' for update;
  if not found then raise exception 'La cuenta ya está cerrada o no existe'; end if;
  select * into current_register from public.business_cash_registers where business_id=p_business_id and status='open' for update;
  if not found then raise exception 'Abre la caja actual antes de cobrar'; end if;
  if not current_register.participating_device_ids @> array[p_device_id] or not exists(select 1 from public.business_cash_participants where register_id=current_register.id and device_id=p_device_id and finished_at is null) then raise exception 'Este celular no participa activamente en la caja'; end if;
  select coalesce(sum(line_total_minor_units::numeric),0) into total from public.business_account_items where account_id=p_account_id;
  if total<=0 then raise exception 'La cuenta no tiene productos'; end if;
  if account.cash_entry_mode_at_open='exact' and p_received::numeric<>total then raise exception 'Este negocio cobra con efectivo exacto'; end if;
  if p_received::numeric<total then raise exception 'El efectivo recibido no cubre el total'; end if;
  change := p_received::numeric-total;
  insert into public.business_account_payments(business_id,account_id,register_id,operation_id,total_minor_units,received_minor_units,change_minor_units,created_by,device_id,recorded_at)
    values(p_business_id,p_account_id,current_register.id,p_operation_id,total::text,p_received,change::text,p_actor_id,p_device_id,p_recorded_at) returning * into created;
  update public.business_accounts set status='paid',paid_at=now(),service_status=case when exists(select 1 from public.business_account_items where account_id=p_account_id and service_status='pending') then 'pending' else 'completed' end where id=p_account_id;
  update public.test_businesses set first_amount_at=coalesce(first_amount_at,now()) where id=p_business_id;
  return created;
end;
$$;
revoke all on function public.pay_business_account(uuid,uuid,text,uuid,uuid,text,timestamptz) from public,anon;
grant execute on function public.pay_business_account(uuid,uuid,text,uuid,uuid,text,timestamptz) to authenticated;
