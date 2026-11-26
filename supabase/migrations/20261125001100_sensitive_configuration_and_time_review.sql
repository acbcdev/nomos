alter table public.business_account_payments
  add column time_zone_at_operation text,
  add column day_start_at_operation time,
  add column operational_day date;
alter table public.business_account_refunds
  add column time_zone_at_operation text,
  add column day_start_at_operation time,
  add column operational_day date;
alter table public.business_payment_corrections
  add column time_zone_at_operation text,
  add column day_start_at_operation time,
  add column operational_day date;
alter table public.business_account_item_cancellations
  add column time_zone_at_operation text,
  add column day_start_at_operation time,
  add column operational_day date;
alter table public.business_cash_movements
  add column time_zone_at_operation text,
  add column day_start_at_operation time,
  add column operational_day date;

update public.business_account_payments p set time_zone_at_operation=b.time_zone,day_start_at_operation=b.operational_day_start,
  operational_day=((p.recorded_at at time zone b.time_zone)-b.operational_day_start)::date from public.test_businesses b where b.id=p.business_id;
update public.business_account_refunds p set time_zone_at_operation=b.time_zone,day_start_at_operation=b.operational_day_start,
  operational_day=((p.recorded_at at time zone b.time_zone)-b.operational_day_start)::date from public.test_businesses b where b.id=p.business_id;
update public.business_payment_corrections p set time_zone_at_operation=b.time_zone,day_start_at_operation=b.operational_day_start,
  operational_day=((p.recorded_at at time zone b.time_zone)-b.operational_day_start)::date from public.test_businesses b where b.id=p.business_id;
update public.business_account_item_cancellations p set time_zone_at_operation=b.time_zone,day_start_at_operation=b.operational_day_start,
  operational_day=((p.recorded_at at time zone b.time_zone)-b.operational_day_start)::date from public.test_businesses b where b.id=p.business_id;
update public.business_cash_movements p set time_zone_at_operation=b.time_zone,day_start_at_operation=b.operational_day_start,
  operational_day=((p.recorded_at at time zone b.time_zone)-b.operational_day_start)::date from public.test_businesses b where b.id=p.business_id;
alter table public.business_account_payments alter column time_zone_at_operation set not null,alter column day_start_at_operation set not null,alter column operational_day set not null;
alter table public.business_account_refunds alter column time_zone_at_operation set not null,alter column day_start_at_operation set not null,alter column operational_day set not null;
alter table public.business_payment_corrections alter column time_zone_at_operation set not null,alter column day_start_at_operation set not null,alter column operational_day set not null;
alter table public.business_account_item_cancellations alter column time_zone_at_operation set not null,alter column day_start_at_operation set not null,alter column operational_day set not null;
alter table public.business_cash_movements alter column time_zone_at_operation set not null,alter column day_start_at_operation set not null,alter column operational_day set not null;

create function public.stamp_business_operational_day()
returns trigger language plpgsql security definer set search_path = '' as $$
declare business public.test_businesses;
begin
  select * into business from public.test_businesses where id=new.business_id;
  if tg_op='INSERT' then
    new.time_zone_at_operation:=business.time_zone;
    new.day_start_at_operation:=business.operational_day_start;
  end if;
  new.operational_day:=((new.recorded_at at time zone new.time_zone_at_operation)-new.day_start_at_operation)::date;
  return new;
end;
$$;
revoke all on function public.stamp_business_operational_day() from public,anon,authenticated;

create trigger stamp_payment_operational_day before insert or update of recorded_at on public.business_account_payments
  for each row execute function public.stamp_business_operational_day();
create trigger stamp_refund_operational_day before insert or update of recorded_at on public.business_account_refunds
  for each row execute function public.stamp_business_operational_day();
create trigger stamp_correction_operational_day before insert or update of recorded_at on public.business_payment_corrections
  for each row execute function public.stamp_business_operational_day();
create trigger stamp_cancellation_operational_day before insert or update of recorded_at on public.business_account_item_cancellations
  for each row execute function public.stamp_business_operational_day();
create trigger stamp_cash_movement_operational_day before insert or update of recorded_at on public.business_cash_movements
  for each row execute function public.stamp_business_operational_day();

create table public.business_operation_time_review_history (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  source text not null check(source in ('payment','refund','correction','cancellation','cash_movement')),
  operation_id uuid not null,
  previous_recorded_at timestamptz not null,
  corrected_recorded_at timestamptz,
  decision text not null check(decision in ('accepted','corrected')),
  reason text not null check(char_length(trim(reason)) between 1 and 500),
  permission text not null default 'operations.review' check(permission='operations.review'),
  reviewed_by uuid not null references auth.users(id),
  reviewed_at timestamptz not null default now()
);
alter table public.business_operation_time_review_history enable row level security;
revoke all on public.business_operation_time_review_history from public,anon,authenticated;

create function public.assert_business_devices_synced(p_business_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.business_devices d join public.test_businesses b on b.id=d.business_id
    where d.business_id=p_business_id and ((d.status='authorized' and d.synced_revision<b.configuration_revision)
      or (d.status='revoked' and d.acknowledged_at is null))) then
    raise exception 'Cambio sensible pendiente: sincroniza estos celulares o decláralos perdidos para excluirlos' using errcode='55000';
  end if;
end;
$$;
revoke all on function public.assert_business_devices_synced(uuid) from public,anon,authenticated;
comment on function public.assert_business_devices_synced(uuid) is 'Reusable gate for sensitive business rules; after locking the business row, call before changing modules, recipes, equivalences, stock controls, counts, cash, or operational day.';

create or replace function public.update_business_setup(
  p_business_id uuid,p_name text,p_accent text,p_currency text,p_locale text,
  p_time_zone text,p_day_start time,p_enabled_modules text[]
) returns void language plpgsql security definer set search_path = '' as $$
declare current_business public.test_businesses;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if char_length(trim(p_name)) not between 1 and 120 then raise exception 'Nombre inválido'; end if;
  if p_accent not in ('menta','lavanda','rosa') then raise exception 'Acento inválido'; end if;
  if p_currency !~ '^[A-Z]{3}$' then raise exception 'Moneda inválida'; end if;
  if p_locale not in ('es-CO','es-MX','es-ES','en-US') then raise exception 'Formato regional inválido'; end if;
  if not exists(select 1 from pg_catalog.pg_timezone_names where name=p_time_zone) then raise exception 'Zona horaria inválida'; end if;
  if not (p_enabled_modules <@ array['pedidos','mesas','inventario','gastos','notas']::text[]) then raise exception 'Módulo inválido'; end if;
  if 'mesas'=any(p_enabled_modules) and not ('pedidos'=any(p_enabled_modules)) then raise exception 'Mesas requiere Pedidos'; end if;
  select * into current_business from public.test_businesses where id=p_business_id for update;
  if not found then raise exception 'Negocio no encontrado' using errcode='P0002'; end if;
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if (current_business.name=trim(p_name) and current_business.accent=p_accent and current_business.currency=p_currency
    and current_business.locale=p_locale and current_business.time_zone=p_time_zone
    and current_business.operational_day_start=p_day_start and current_business.enabled_modules=p_enabled_modules) then return; end if;
  if current_business.operational_day_start<>p_day_start or current_business.time_zone<>p_time_zone or current_business.enabled_modules<>p_enabled_modules
    or current_business.currency<>p_currency or current_business.locale<>p_locale then
    perform public.assert_business_devices_synced(p_business_id);
  end if;
  update public.test_businesses set name=trim(p_name),accent=p_accent,currency=p_currency,locale=p_locale,
    time_zone=p_time_zone,operational_day_start=p_day_start,enabled_modules=p_enabled_modules,
    configuration_revision=configuration_revision+1
  where id=p_business_id and (first_amount_at is null or currency=p_currency);
  if not found then raise exception 'La moneda ya está fijada o el negocio no existe' using errcode='22023'; end if;
end;
$$;

create or replace function public.update_offline_authorization_limits(p_business_id uuid,p_margin_hours integer,p_hard_limit_hours integer)
returns void language plpgsql security definer set search_path = '' as $$
declare current_business public.test_businesses;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if p_margin_hours not between 0 and 48 or p_hard_limit_hours not between 12 and 168 or p_margin_hours>p_hard_limit_hours then raise exception 'Margen o límite de autorización inválido'; end if;
  select * into current_business from public.test_businesses where id=p_business_id for update;
  if not found then raise exception 'Negocio no encontrado' using errcode='P0002'; end if;
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if current_business.offline_margin_hours=p_margin_hours and current_business.offline_hard_limit_hours=p_hard_limit_hours then return; end if;
  perform public.assert_business_devices_synced(p_business_id);
  update public.test_businesses set offline_margin_hours=p_margin_hours,offline_hard_limit_hours=p_hard_limit_hours,configuration_revision=configuration_revision+1
    where id=p_business_id;
end;
$$;

create function public.update_business_configuration(
  p_business_id uuid,p_name text,p_accent text,p_currency text,p_locale text,p_time_zone text,p_day_start time,p_enabled_modules text[],
  p_margin_hours integer,p_hard_limit_hours integer,p_cash_mode text,p_counter_timing text,p_takeout_timing text,p_refund_mode text
) returns void language plpgsql security definer set search_path = '' as $$
declare current_business public.test_businesses; sensitive_change boolean;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if char_length(trim(p_name)) not between 1 and 120 or p_accent not in ('menta','lavanda','rosa') or p_currency !~ '^[A-Z]{3}$'
    or p_locale not in ('es-CO','es-MX','es-ES','en-US') or not exists(select 1 from pg_catalog.pg_timezone_names where name=p_time_zone)
    or not (p_enabled_modules <@ array['pedidos','mesas','inventario','gastos','notas']::text[])
    or ('mesas'=any(p_enabled_modules) and not ('pedidos'=any(p_enabled_modules)))
    or p_margin_hours not between 0 and 48 or p_hard_limit_hours not between 12 and 168 or p_margin_hours>p_hard_limit_hours
    or p_cash_mode not in ('exact','received') or p_counter_timing not in ('before_service','after_service')
    or p_takeout_timing not in ('before_service','after_service') or p_refund_mode not in ('disabled','total_only','total_and_items') then
    raise exception 'Configuración del negocio inválida';
  end if;
  select * into current_business from public.test_businesses where id=p_business_id for update;
  if not found then raise exception 'Negocio no encontrado' using errcode='P0002'; end if;
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if current_business.first_amount_at is not null and current_business.currency<>p_currency then raise exception 'La moneda ya está fijada' using errcode='22023'; end if;
  sensitive_change:=current_business.currency<>p_currency or current_business.locale<>p_locale or current_business.time_zone<>p_time_zone
    or current_business.operational_day_start<>p_day_start or current_business.enabled_modules<>p_enabled_modules
    or current_business.offline_margin_hours<>p_margin_hours or current_business.offline_hard_limit_hours<>p_hard_limit_hours
    or current_business.cash_entry_mode<>p_cash_mode or current_business.counter_payment_timing<>p_counter_timing
    or current_business.takeout_payment_timing<>p_takeout_timing or current_business.refund_mode<>p_refund_mode;
  if sensitive_change then perform public.assert_business_devices_synced(p_business_id); end if;
  if current_business.name=trim(p_name) and current_business.accent=p_accent and not sensitive_change then return; end if;
  update public.test_businesses set name=trim(p_name),accent=p_accent,currency=p_currency,locale=p_locale,time_zone=p_time_zone,
    operational_day_start=p_day_start,enabled_modules=p_enabled_modules,offline_margin_hours=p_margin_hours,offline_hard_limit_hours=p_hard_limit_hours,
    cash_entry_mode=p_cash_mode,counter_payment_timing=p_counter_timing,takeout_payment_timing=p_takeout_timing,refund_mode=p_refund_mode,
    configuration_revision=configuration_revision+1 where id=p_business_id;
end;
$$;
revoke all on function public.update_business_configuration(uuid,text,text,text,text,text,time,text[],integer,integer,text,text,text,text) from public,anon;
grant execute on function public.update_business_configuration(uuid,text,text,text,text,text,time,text[],integer,integer,text,text,text,text) to authenticated;

create function public.list_business_device_sync_status(p_business_id uuid)
returns table(device_id text,name text,status text,synced_revision integer,required_revision integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  return query select d.device_id,d.name,d.status,d.synced_revision,b.configuration_revision
    from public.business_devices d join public.test_businesses b on b.id=d.business_id
    where d.business_id=p_business_id and ((d.status='authorized' and d.synced_revision<b.configuration_revision)
      or (d.status='revoked' and d.acknowledged_at is null)) order by d.name;
end;
$$;
revoke all on function public.list_business_device_sync_status(uuid) from public,anon;
grant execute on function public.list_business_device_sync_status(uuid) to authenticated;

create or replace function public.revoke_business_device(p_business_id uuid,p_device_id uuid,p_lost boolean,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'devices.revoke') then raise exception 'Permiso para revocar celulares requerido' using errcode='42501'; end if;
  if p_lost and char_length(trim(p_reason)) not between 1 and 500 then raise exception 'Escribe el motivo de pérdida'; end if;
  update public.business_devices set status=case when p_lost then 'lost' else 'revoked' end,revoked_at=now(),
    acknowledged_at=null,lost_reason=case when p_lost then trim(p_reason) else null end
  where business_id=p_business_id and id=p_device_id and status='authorized';
  if not found then raise exception 'Celular no encontrado o ya revocado' using errcode='P0002'; end if;
end;
$$;
revoke all on function public.revoke_business_device(uuid,uuid,boolean,text) from public,anon;
grant execute on function public.revoke_business_device(uuid,uuid,boolean,text) to authenticated;

create function public.business_operation_time_is_doubtful(p_business_id uuid,p_recorded_at timestamptz,p_received_at timestamptz,p_operational_day date,p_time_zone text,p_day_start time)
returns boolean language sql stable security definer set search_path = '' as $$
  select abs(extract(epoch from p_recorded_at-p_received_at))>300
    or p_recorded_at<p_received_at-interval '5 minutes'
    or p_operational_day<((p_received_at at time zone p_time_zone)-p_day_start)::date
    or exists(
      select 1 from public.business_cash_registers c
      where c.business_id=p_business_id and c.status='closed'
        and c.closed_at between p_recorded_at and p_received_at
        and p_operational_day<=((c.closed_at at time zone p_time_zone)-p_day_start)::date
    );
$$;
revoke all on function public.business_operation_time_is_doubtful(uuid,timestamptz,timestamptz,date,text,time) from public,anon,authenticated;

create or replace function public.has_business_time_review_pending(p_business_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.business_account_payments p where p.business_id=p_business_id and p.time_reviewed_at is null and public.business_operation_time_is_doubtful(p_business_id,p.recorded_at,p.created_at,p.operational_day,p.time_zone_at_operation,p.day_start_at_operation)
    union all select 1 from public.business_account_refunds p where p.business_id=p_business_id and p.time_reviewed_at is null and public.business_operation_time_is_doubtful(p_business_id,p.recorded_at,p.created_at,p.operational_day,p.time_zone_at_operation,p.day_start_at_operation)
    union all select 1 from public.business_payment_corrections p where p.business_id=p_business_id and p.time_reviewed_at is null and public.business_operation_time_is_doubtful(p_business_id,p.recorded_at,p.created_at,p.operational_day,p.time_zone_at_operation,p.day_start_at_operation)
    union all select 1 from public.business_account_item_cancellations p where p.business_id=p_business_id and p.time_reviewed_at is null and public.business_operation_time_is_doubtful(p_business_id,p.recorded_at,p.created_at,p.operational_day,p.time_zone_at_operation,p.day_start_at_operation)
    union all select 1 from public.business_cash_movements p where p.business_id=p_business_id and p.time_reviewed_at is null and public.business_operation_time_is_doubtful(p_business_id,p.recorded_at,p.created_at,p.operational_day,p.time_zone_at_operation,p.day_start_at_operation)
  );
$$;
revoke all on function public.has_business_time_review_pending(uuid) from public,anon,authenticated;

create function public.prevent_close_with_time_review()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status='open' and new.status='closed' and public.has_business_time_review_pending(new.business_id) then
    raise exception 'Hay horas dudosas pendientes de revisar' using errcode='55000';
  end if;
  return new;
end;
$$;
revoke all on function public.prevent_close_with_time_review() from public,anon,authenticated;
create trigger prevent_close_with_time_review before update of status on public.business_cash_registers
  for each row execute function public.prevent_close_with_time_review();

create function public.list_business_time_review_queue(p_business_id uuid)
returns table(source text,operation_id uuid,recorded_at timestamptz,received_at timestamptz,operational_day date,actor text,device_id text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'operations.review') then raise exception 'Permiso para revisar operaciones requerido' using errcode='42501'; end if;
  return query
  select op.source,op.operation_id,op.recorded_at,op.received_at,op.operational_day,u.email::text,op.device_id
  from (
    select 'payment'::text source,p.operation_id,p.recorded_at,p.created_at received_at,p.operational_day,p.time_zone_at_operation,p.day_start_at_operation,p.device_id,p.created_by from public.business_account_payments p where p.business_id=p_business_id and p.time_reviewed_at is null
    union all select 'refund',r.operation_id,r.recorded_at,r.created_at,r.operational_day,r.time_zone_at_operation,r.day_start_at_operation,r.device_id,r.created_by from public.business_account_refunds r where r.business_id=p_business_id and r.time_reviewed_at is null
    union all select 'correction',c.operation_id,c.recorded_at,c.created_at,c.operational_day,c.time_zone_at_operation,c.day_start_at_operation,c.device_id,c.created_by from public.business_payment_corrections c where c.business_id=p_business_id and c.time_reviewed_at is null
    union all select 'cancellation',c.operation_id,c.recorded_at,c.created_at,c.operational_day,c.time_zone_at_operation,c.day_start_at_operation,c.device_id,c.created_by from public.business_account_item_cancellations c where c.business_id=p_business_id and c.time_reviewed_at is null
    union all select 'cash_movement',m.operation_id,m.recorded_at,m.created_at,m.operational_day,m.time_zone_at_operation,m.day_start_at_operation,m.device_id,m.created_by from public.business_cash_movements m where m.business_id=p_business_id and m.time_reviewed_at is null
  ) op join auth.users u on u.id=op.created_by
  where public.business_operation_time_is_doubtful(p_business_id,op.recorded_at,op.received_at,op.operational_day,op.time_zone_at_operation,op.day_start_at_operation)
  order by op.received_at;
end;
$$;
revoke all on function public.list_business_time_review_queue(uuid) from public,anon;
grant execute on function public.list_business_time_review_queue(uuid) to authenticated;

create function public.review_business_operation_time(p_business_id uuid,p_source text,p_operation_id uuid,p_decision text,p_corrected_at timestamptz,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare original_time timestamptz; zone text; day_start time; affected integer;
begin
  if not public.member_has_permission(p_business_id,'operations.review') then raise exception 'Permiso para revisar operaciones requerido' using errcode='42501'; end if;
  if p_source not in ('payment','refund','correction','cancellation','cash_movement') or p_decision not in ('accepted','corrected') or char_length(trim(p_reason)) not between 1 and 500 then raise exception 'Resolución temporal inválida'; end if;
  if (p_decision='accepted' and p_corrected_at is not null) or (p_decision='corrected' and p_corrected_at is null) then raise exception 'La resolución debe incluir la hora corregida solo cuando corresponde'; end if;
  if not exists(select 1 from public.list_business_time_review_queue(p_business_id) q where q.source=p_source and q.operation_id=p_operation_id) then raise exception 'La operación no está pendiente de revisión temporal'; end if;
  if p_source='payment' then
    select recorded_at into original_time from public.business_account_payments where business_id=p_business_id and operation_id=p_operation_id;
    update public.business_account_payments set recorded_at=coalesce(p_corrected_at,recorded_at),time_reviewed_at=now() where business_id=p_business_id and operation_id=p_operation_id and time_reviewed_at is null;
  elsif p_source='refund' then
    select recorded_at into original_time from public.business_account_refunds where business_id=p_business_id and operation_id=p_operation_id;
    update public.business_account_refunds set recorded_at=coalesce(p_corrected_at,recorded_at),time_reviewed_at=now() where business_id=p_business_id and operation_id=p_operation_id and time_reviewed_at is null;
  elsif p_source='correction' then
    select recorded_at into original_time from public.business_payment_corrections where business_id=p_business_id and operation_id=p_operation_id;
    update public.business_payment_corrections set recorded_at=coalesce(p_corrected_at,recorded_at),time_reviewed_at=now() where business_id=p_business_id and operation_id=p_operation_id and time_reviewed_at is null;
  elsif p_source='cancellation' then
    select recorded_at into original_time from public.business_account_item_cancellations where business_id=p_business_id and operation_id=p_operation_id;
    update public.business_account_item_cancellations set recorded_at=coalesce(p_corrected_at,recorded_at),time_reviewed_at=now() where business_id=p_business_id and operation_id=p_operation_id and time_reviewed_at is null;
  else
    select recorded_at into original_time from public.business_cash_movements where business_id=p_business_id and operation_id=p_operation_id;
    update public.business_cash_movements set recorded_at=coalesce(p_corrected_at,recorded_at),time_reviewed_at=now() where business_id=p_business_id and operation_id=p_operation_id and time_reviewed_at is null;
  end if;
  get diagnostics affected=row_count;
  if affected=0 then raise exception 'La operación ya fue revisada o no existe'; end if;
  insert into public.business_operation_time_review_history(business_id,source,operation_id,previous_recorded_at,corrected_recorded_at,decision,reason,reviewed_by)
    values(p_business_id,p_source,p_operation_id,original_time,p_corrected_at,p_decision,trim(p_reason),auth.uid());
end;
$$;
revoke all on function public.review_business_operation_time(uuid,text,uuid,text,timestamptz,text) from public,anon;
grant execute on function public.review_business_operation_time(uuid,text,uuid,text,timestamptz,text) to authenticated;

create function public.list_business_operation_time_review_history(p_business_id uuid)
returns table(source text,operation_id uuid,previous_recorded_at timestamptz,corrected_recorded_at timestamptz,decision text,reason text,permission text,reviewed_by text,reviewed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'operations.review') then raise exception 'Permiso para revisar operaciones requerido' using errcode='42501'; end if;
  return query select h.source,h.operation_id,h.previous_recorded_at,h.corrected_recorded_at,h.decision,h.reason,h.permission,u.email::text,h.reviewed_at
    from public.business_operation_time_review_history h join auth.users u on u.id=h.reviewed_by
    where h.business_id=p_business_id order by h.reviewed_at desc;
end;
$$;
revoke all on function public.list_business_operation_time_review_history(uuid) from public,anon;
grant execute on function public.list_business_operation_time_review_history(uuid) to authenticated;
