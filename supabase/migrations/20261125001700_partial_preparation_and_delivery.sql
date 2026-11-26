alter table public.test_businesses
  add column counter_service_tracking boolean not null default true,
  add column takeout_service_tracking boolean not null default true;
alter table public.business_accounts add column service_tracking_at_open boolean not null default true;
alter table public.business_account_items
  add column ready_quantity integer not null default 0,
  add column delivered_quantity integer not null default 0;
update public.business_account_items set delivered_quantity=coalesce(quantity,1) where service_status='delivered';

create table public.business_account_item_service_movements (
  operation_id uuid primary key,
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  item_id uuid not null references public.business_account_items(id),
  movement text not null check (movement in ('prepared','delivered')),
  quantity integer,
  created_by uuid not null references auth.users(id),
  device_id text not null,
  recorded_at timestamptz not null,
  created_at timestamptz not null default now(),
  time_zone_at_operation text not null,
  day_start_at_operation time not null,
  operational_day date not null,
  time_reviewed_at timestamptz,
  check (quantity is null or quantity between 1 and 100000)
);
alter table public.business_account_item_service_movements enable row level security;
revoke all on public.business_account_item_service_movements from public,anon,authenticated;
create trigger stamp_service_movement_operational_day before insert or update of recorded_at on public.business_account_item_service_movements
  for each row execute function public.stamp_business_operational_day();

drop function public.update_business_configuration(uuid,text,text,text,text,text,time,text[],integer,integer,text,text,text,text);
create function public.update_business_configuration(
  p_business_id uuid,p_name text,p_accent text,p_currency text,p_locale text,p_time_zone text,p_day_start time,p_enabled_modules text[],
  p_margin_hours integer,p_hard_limit_hours integer,p_cash_mode text,p_counter_timing text,p_takeout_timing text,p_refund_mode text,
  p_counter_service_tracking boolean,p_takeout_service_tracking boolean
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
    or current_business.takeout_payment_timing<>p_takeout_timing or current_business.refund_mode<>p_refund_mode
    or current_business.counter_service_tracking<>p_counter_service_tracking or current_business.takeout_service_tracking<>p_takeout_service_tracking;
  if sensitive_change then perform public.assert_business_devices_synced(p_business_id); end if;
  if current_business.name=trim(p_name) and current_business.accent=p_accent and not sensitive_change then return; end if;
  update public.test_businesses set name=trim(p_name),accent=p_accent,currency=p_currency,locale=p_locale,time_zone=p_time_zone,
    operational_day_start=p_day_start,enabled_modules=p_enabled_modules,offline_margin_hours=p_margin_hours,offline_hard_limit_hours=p_hard_limit_hours,
    cash_entry_mode=p_cash_mode,counter_payment_timing=p_counter_timing,takeout_payment_timing=p_takeout_timing,refund_mode=p_refund_mode,
    counter_service_tracking=p_counter_service_tracking,takeout_service_tracking=p_takeout_service_tracking,
    configuration_revision=configuration_revision+1 where id=p_business_id;
end;
$$;
revoke all on function public.update_business_configuration(uuid,text,text,text,text,text,time,text[],integer,integer,text,text,text,text,boolean,boolean) from public,anon;
grant execute on function public.update_business_configuration(uuid,text,text,text,text,text,time,text[],integer,integer,text,text,text,text,boolean,boolean) to authenticated;

drop function public.create_business_account(uuid,uuid,text,uuid,text,text,uuid,uuid);
create function public.create_business_account(
  p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_name text,p_service_mode text,
  p_linked_from uuid default null,p_table_id uuid default null
) returns public.business_accounts language plpgsql security definer set search_path = '' as $$
declare current_register public.business_cash_registers; existing public.business_accounts; created public.business_accounts; cash_mode text; payment_timing text; linked_table_id uuid; assigned_table_id uuid; business_modules text[]; tracking boolean;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'orders.write') then raise exception 'Permiso para registrar ventas requerido' using errcode='42501'; end if;
  if char_length(trim(p_name)) not between 1 and 120 or p_service_mode not in ('counter','takeout') then raise exception 'Cuenta inválida'; end if;
  select * into existing from public.business_accounts where opening_operation_id=p_operation_id;
  if found then
    if existing.business_id=p_business_id and existing.name=trim(p_name) and existing.service_mode=p_service_mode and existing.linked_from is not distinct from p_linked_from and existing.table_id is not distinct from p_table_id then return existing; end if;
    raise exception 'Identificador de cuenta ya usado' using errcode='23505';
  end if;
  select * into current_register from public.business_cash_registers where business_id=p_business_id and status='open';
  if not found then raise exception 'Abre la caja antes de iniciar una venta'; end if;
  if not current_register.participating_device_ids @> array[p_device_id] then raise exception 'Este celular no participa en la caja'; end if;
  if p_linked_from is not null then
    select a.table_id into linked_table_id from public.business_accounts a where a.id=p_linked_from and a.business_id=p_business_id and a.status='paid';
    if not found then raise exception 'La cuenta original no está pagada'; end if;
  end if;
  select cash_entry_mode,case when p_service_mode='counter' then counter_payment_timing else takeout_payment_timing end,
    case when p_service_mode='counter' then counter_service_tracking else takeout_service_tracking end,enabled_modules
    into cash_mode,payment_timing,tracking,business_modules from public.test_businesses where id=p_business_id;
  if 'mesas'=any(business_modules) then
    assigned_table_id:=coalesce(p_table_id,linked_table_id);
    if assigned_table_id is not null and not exists(select 1 from public.business_tables t where t.id=assigned_table_id and t.business_id=p_business_id) then raise exception 'Selecciona una mesa del negocio'; end if;
  elsif p_table_id is not null then raise exception 'Mesas no está habilitado';
  end if;
  insert into public.business_accounts(business_id,register_id,opening_operation_id,linked_from,table_id,name,service_mode,cash_entry_mode_at_open,payment_timing_at_open,service_tracking_at_open,created_by)
    values(p_business_id,current_register.id,p_operation_id,p_linked_from,assigned_table_id,trim(p_name),p_service_mode,cash_mode,payment_timing,tracking,p_actor_id) returning * into created;
  if assigned_table_id is not null then update public.business_tables set status='occupied',released_by=null,released_at=null where id=assigned_table_id; end if;
  return created;
end;
$$;
revoke all on function public.create_business_account(uuid,uuid,text,uuid,text,text,uuid,uuid) from public,anon;
grant execute on function public.create_business_account(uuid,uuid,text,uuid,text,text,uuid,uuid) to authenticated;

create or replace function public.add_business_account_item(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_account_id uuid,p_product_id uuid,p_quantity integer,p_amount text,p_delivered boolean default true)
returns public.business_account_items language plpgsql security definer set search_path = '' as $$
declare product public.business_products; account public.business_accounts; existing public.business_account_items; total numeric; units integer; is_delivered boolean;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'orders.write') then raise exception 'Permiso para registrar ventas requerido' using errcode='42501'; end if;
  select * into existing from public.business_account_items where operation_id=p_operation_id and transfer_operation_id is null;
  if found then
    if existing.account_id=p_account_id and existing.product_id=p_product_id and existing.quantity is not distinct from p_quantity
      and existing.service_status=(case when p_delivered then 'delivered' else 'pending' end)
      and ((existing.sale_mode='amount' and existing.line_total_minor_units=p_amount) or (existing.sale_mode='quantity' and p_amount is null)) then return existing; end if;
    raise exception 'Identificador de producto ya usado' using errcode='23505';
  end if;
  select * into account from public.business_accounts where id=p_account_id and business_id=p_business_id and status='open' for update;
  if not found then raise exception 'Cuenta abierta no encontrada'; end if;
  if not account.service_tracking_at_open and not p_delivered then raise exception 'El seguimiento está desactivado; registra el producto como ya entregado'; end if;
  if p_delivered and account.payment_timing_at_open='before_service' then raise exception 'Cobra la cuenta antes de entregar los productos'; end if;
  select * into product from public.business_products where id=p_product_id and business_id=p_business_id and active;
  if not found then raise exception 'Producto activo no encontrado'; end if;
  if product.sale_mode='quantity' then
    if p_quantity is null or p_quantity not between 1 and 100000 or p_amount is not null then raise exception 'Cantidad inválida'; end if;
    total:=product.price_minor_units::numeric*p_quantity; units:=p_quantity;
  else
    if p_quantity is not null or p_amount is null or p_amount !~ '^(0|[1-9][0-9]*)$' or char_length(p_amount)>30 or p_amount::numeric<=0 then raise exception 'Importe de venta inválido'; end if;
    total:=p_amount::numeric; units:=1;
  end if;
  if total>999999999999999999999999999999 then raise exception 'Importe supera el máximo'; end if;
  is_delivered:=p_delivered;
  insert into public.business_account_items(business_id,account_id,operation_id,product_id,product_name,sale_mode,quantity,unit_price_minor_units,line_total_minor_units,service_status,delivered_quantity,created_by)
    values(p_business_id,p_account_id,p_operation_id,product.id,product.name,product.sale_mode,p_quantity,product.price_minor_units,total::text,case when is_delivered then 'delivered' else 'pending' end,case when is_delivered then units else 0 end,p_actor_id) returning * into existing;
  return existing;
end;
$$;
revoke all on function public.add_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer,text,boolean) from public,anon;
grant execute on function public.add_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer,text,boolean) to authenticated;

create function public.record_business_item_service_movement(
  p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_item_id uuid,p_movement text,p_quantity integer,p_recorded_at timestamptz
) returns public.business_account_items language plpgsql security definer set search_path = '' as $$
declare existing public.business_account_item_service_movements; item public.business_account_items; account public.business_accounts; units integer; movement_quantity integer;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'orders.write') then raise exception 'Permiso para preparar o entregar productos requerido' using errcode='42501'; end if;
  if p_movement not in ('prepared','delivered') then raise exception 'Movimiento de servicio inválido'; end if;
  select * into existing from public.business_account_item_service_movements where operation_id=p_operation_id;
  if found then
    if existing.business_id=p_business_id and existing.item_id=p_item_id and existing.movement=p_movement and existing.quantity is not distinct from p_quantity then
      select * into item from public.business_account_items where id=p_item_id; return item;
    end if;
    raise exception 'Identificador de movimiento de servicio ya usado' using errcode='23505';
  end if;
  select * into item from public.business_account_items where id=p_item_id and business_id=p_business_id;
  if not found then raise exception 'Producto no encontrado' using errcode='P0002'; end if;
  select * into account from public.business_accounts where id=item.account_id and business_id=p_business_id for update;
  if account.status not in ('open','paid') then raise exception 'La cuenta no admite movimientos de atención'; end if;
  if not account.service_tracking_at_open and p_movement='prepared' then raise exception 'El seguimiento de preparación está desactivado para esta cuenta'; end if;
  select * into item from public.business_account_items where id=p_item_id for update;
  units:=coalesce(item.quantity,1);
  if item.sale_mode='amount' then
    if p_quantity is not null then raise exception 'La venta por importe se prepara y entrega como línea completa'; end if;
    movement_quantity:=1;
  else
    if p_quantity is not null and p_quantity not between 1 and 100000 then raise exception 'Indica una cantidad válida'; end if;
    movement_quantity:=coalesce(p_quantity,case when p_movement='prepared' then units-item.delivered_quantity-item.ready_quantity else units-item.delivered_quantity end);
    if movement_quantity not between 1 and 100000 then raise exception 'No quedan cantidades por mover'; end if;
  end if;
  if p_movement='prepared' then
    update public.business_account_items set ready_quantity=ready_quantity+movement_quantity where id=p_item_id returning * into item;
  else
    if account.payment_timing_at_open='before_service' and account.status<>'paid' then raise exception 'Cobra la cuenta antes de entregar los productos'; end if;
    update public.business_account_items set ready_quantity=ready_quantity-movement_quantity,delivered_quantity=delivered_quantity+movement_quantity,
      service_status=case when delivered_quantity+movement_quantity>=units then 'delivered' else 'pending' end,
      delivery_operation_id=coalesce(delivery_operation_id,p_operation_id),delivered_at=case when delivered_quantity+movement_quantity>=units then now() else delivered_at end
      where id=p_item_id returning * into item;
    if account.status='paid' and not exists(select 1 from public.business_account_items where account_id=account.id and service_status='pending') then
      update public.business_accounts set service_status='completed' where id=account.id;
    end if;
  end if;
  insert into public.business_account_item_service_movements(operation_id,business_id,item_id,movement,quantity,created_by,device_id,recorded_at,time_zone_at_operation,day_start_at_operation,operational_day)
    select p_operation_id,p_business_id,p_item_id,p_movement,p_quantity,p_actor_id,p_device_id,p_recorded_at,b.time_zone,b.operational_day_start,((p_recorded_at at time zone b.time_zone)-b.operational_day_start)::date
    from public.test_businesses b where b.id=p_business_id;
  return item;
end;
$$;
revoke all on function public.record_business_item_service_movement(uuid,uuid,text,uuid,uuid,text,integer,timestamptz) from public,anon,authenticated;

drop function public.mark_business_item_delivered(uuid,uuid,text,uuid,uuid);
create function public.mark_business_item_prepared(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_item_id uuid,p_quantity integer default null,p_recorded_at timestamptz default now())
returns public.business_account_items language sql security definer set search_path = '' as $$
  select public.record_business_item_service_movement(p_operation_id,p_business_id,p_device_id,p_actor_id,p_item_id,'prepared',p_quantity,p_recorded_at);
$$;
create function public.mark_business_item_delivered(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_item_id uuid,p_quantity integer default null,p_recorded_at timestamptz default now())
returns public.business_account_items language sql security definer set search_path = '' as $$
  select public.record_business_item_service_movement(p_operation_id,p_business_id,p_device_id,p_actor_id,p_item_id,'delivered',p_quantity,p_recorded_at);
$$;
revoke all on function public.mark_business_item_prepared(uuid,uuid,text,uuid,uuid,integer,timestamptz) from public,anon;
grant execute on function public.mark_business_item_prepared(uuid,uuid,text,uuid,uuid,integer,timestamptz) to authenticated;
revoke all on function public.mark_business_item_delivered(uuid,uuid,text,uuid,uuid,integer,timestamptz) from public,anon;
grant execute on function public.mark_business_item_delivered(uuid,uuid,text,uuid,uuid,integer,timestamptz) to authenticated;

create or replace function public.complete_business_unverified_operation(p_business_id uuid,p_operation_id uuid,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare operation public.business_unverified_operations; operation_applied boolean;
begin
  select * into operation from public.business_unverified_operations where business_id=p_business_id and operation_id=p_operation_id and status in ('accepted','corrected') for update;
  if not found or not exists(
    select 1 from public.business_devices d where d.business_id=p_business_id and d.device_id=operation.device_id and d.status='authorized'
      and operation.actor_id=any(d.authorized_user_ids) and auth.uid()=any(d.authorized_user_ids || array[d.prepared_by])
  ) then raise exception 'El celular original debe sincronizar la operación aprobada' using errcode='42501'; end if;
  operation_applied:=case operation.source
    when 'account' then exists(select 1 from public.business_accounts where business_id=p_business_id and opening_operation_id=p_operation_id)
    when 'item' then exists(select 1 from public.business_account_items where business_id=p_business_id and operation_id=p_operation_id)
      or exists(select 1 from public.business_account_item_transfers where business_id=p_business_id and operation_id=p_operation_id)
    when 'payment' then exists(select 1 from public.business_account_payments where business_id=p_business_id and operation_id=p_operation_id)
    when 'delivery' then exists(select 1 from public.business_account_items where business_id=p_business_id and delivery_operation_id=p_operation_id)
      or exists(select 1 from public.business_account_item_service_movements where business_id=p_business_id and operation_id=p_operation_id)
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

create or replace function public.list_business_time_review_queue(p_business_id uuid)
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
    union all select sm.movement,sm.operation_id,sm.recorded_at,sm.created_at,sm.operational_day,sm.time_zone_at_operation,sm.day_start_at_operation,sm.device_id,sm.created_by from public.business_account_item_service_movements sm where sm.business_id=p_business_id and sm.time_reviewed_at is null
  ) op join auth.users u on u.id=op.created_by
  where public.business_operation_time_is_doubtful(p_business_id,op.recorded_at,op.received_at,op.operational_day,op.time_zone_at_operation,op.day_start_at_operation)
  order by op.received_at;
end;
$$;
revoke all on function public.list_business_time_review_queue(uuid) from public,anon;
grant execute on function public.list_business_time_review_queue(uuid) to authenticated;

create or replace function public.review_business_operation_time(p_business_id uuid,p_source text,p_operation_id uuid,p_decision text,p_corrected_at timestamptz,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare original_time timestamptz; affected integer;
begin
  if not public.member_has_permission(p_business_id,'operations.review') then raise exception 'Permiso para revisar operaciones requerido' using errcode='42501'; end if;
  if p_source not in ('payment','refund','correction','cancellation','cash_movement','prepared','delivered') or p_decision not in ('accepted','corrected') or char_length(trim(p_reason)) not between 1 and 500 then raise exception 'Resolución temporal inválida'; end if;
  if (p_decision='accepted' and p_corrected_at is not null) or (p_decision='corrected' and p_corrected_at is null) then raise exception 'La resolución debe incluir la hora corregida solo cuando corresponde'; end if;
  if not exists(select 1 from public.list_business_time_review_queue(p_business_id) q where q.source=p_source and q.operation_id=p_operation_id) then raise exception 'La operación no está pendiente de revisión temporal'; end if;
  if p_source='prepared' or p_source='delivered' then
    select recorded_at into original_time from public.business_account_item_service_movements where business_id=p_business_id and operation_id=p_operation_id and movement=p_source;
    update public.business_account_item_service_movements set recorded_at=coalesce(p_corrected_at,recorded_at),time_reviewed_at=now() where business_id=p_business_id and operation_id=p_operation_id and movement=p_source and time_reviewed_at is null;
  elsif p_source='payment' then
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

create or replace function public.move_business_account_item(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_source_item_id uuid,p_destination_account_id uuid,p_quantity integer default null)
returns public.business_account_item_transfers language plpgsql security definer set search_path = '' as $$
declare existing public.business_account_item_transfers; source_item public.business_account_items; source_account public.business_accounts; destination_account public.business_accounts; moved_amount numeric; destination_item public.business_account_items; original_source_account_id uuid; moved_ready integer; moved_delivered integer; moved_quantity integer;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'orders.write') then raise exception 'Permiso para separar cuentas requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'pedidos'=any(enabled_modules) and 'mesas'=any(enabled_modules)) then raise exception 'Mesas requiere Pedidos y debe estar habilitado'; end if;
  select * into existing from public.business_account_item_transfers where operation_id=p_operation_id;
  if found then
    if existing.business_id=p_business_id then return existing; end if;
    raise exception 'Identificador de traslado ya usado' using errcode='23505';
  end if;
  select * into source_item from public.business_account_items where id=p_source_item_id and business_id=p_business_id;
  if not found then raise exception 'Producto de origen no encontrado' using errcode='P0002'; end if;
  original_source_account_id:=source_item.account_id;
  perform 1 from public.business_accounts where business_id=p_business_id and id in (original_source_account_id,p_destination_account_id) order by id for update;
  select * into source_item from public.business_account_items where id=p_source_item_id and business_id=p_business_id for update;
  if not found or source_item.account_id<>original_source_account_id then raise exception 'El producto cambió de cuenta; actualiza e intenta de nuevo' using errcode='40001'; end if;
  select * into source_account from public.business_accounts where id=original_source_account_id and business_id=p_business_id;
  select * into destination_account from public.business_accounts where id=p_destination_account_id and business_id=p_business_id;
  if source_account.status<>'open' or destination_account.status<>'open' then raise exception 'Solo se trasladan productos no cobrados entre cuentas abiertas'; end if;
  if source_account.id=destination_account.id or source_account.table_id is null or source_account.table_id is distinct from destination_account.table_id then raise exception 'El destino debe ser otra cuenta de la misma mesa'; end if;
  if source_item.sale_mode='amount' then
    if p_quantity is not null then raise exception 'La venta por importe se traslada como línea completa'; end if;
    moved_amount:=source_item.line_total_minor_units::numeric;
    update public.business_account_items set account_id=p_destination_account_id where id=source_item.id returning * into destination_item;
  elsif p_quantity is null or p_quantity<1 or p_quantity>source_item.quantity then
    raise exception 'Indica una cantidad válida para el traslado';
  elsif p_quantity=source_item.quantity then
    moved_amount:=source_item.line_total_minor_units::numeric;
    update public.business_account_items set account_id=p_destination_account_id where id=source_item.id returning * into destination_item;
  else
    moved_quantity:=p_quantity;
    moved_amount:=floor(source_item.line_total_minor_units::numeric*moved_quantity/source_item.quantity);
    moved_ready:=floor(source_item.ready_quantity::numeric*moved_quantity/source_item.quantity);
    moved_delivered:=floor(source_item.delivered_quantity::numeric*moved_quantity/source_item.quantity);
    update public.business_account_items set quantity=quantity-moved_quantity,line_total_minor_units=(line_total_minor_units::numeric-moved_amount)::text,
      ready_quantity=ready_quantity-moved_ready,delivered_quantity=delivered_quantity-moved_delivered,
      service_status=case when delivered_quantity-moved_delivered>=quantity-moved_quantity then 'delivered' else 'pending' end
      where id=source_item.id;
    insert into public.business_account_items(business_id,account_id,operation_id,transfer_operation_id,product_id,product_name,sale_mode,quantity,unit_price_minor_units,line_total_minor_units,service_status,ready_quantity,delivered_quantity,created_by,created_at)
      values(source_item.business_id,destination_account.id,source_item.operation_id,p_operation_id,source_item.product_id,source_item.product_name,source_item.sale_mode,moved_quantity,source_item.unit_price_minor_units,moved_amount::text,
        case when moved_delivered>=moved_quantity then 'delivered' else 'pending' end,moved_ready,moved_delivered,source_item.created_by,source_item.created_at)
      returning * into destination_item;
  end if;
  insert into public.business_account_item_transfers(operation_id,business_id,source_account_id,destination_account_id,source_item_id,destination_item_id,quantity,amount_minor_units,created_by)
    values(p_operation_id,p_business_id,source_account.id,destination_account.id,source_item.id,destination_item.id,p_quantity,moved_amount::text,p_actor_id) returning * into existing;
  return existing;
end;
$$;
revoke all on function public.move_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer) from public,anon;
grant execute on function public.move_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer) to authenticated;
