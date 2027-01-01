-- Encargos: orders delivered later. The advance and the balance enter the open cash register
-- when they are collected, through the same cash movement used by every other entry.
alter table public.test_businesses drop constraint test_businesses_enabled_modules_check;
alter table public.test_businesses add constraint test_businesses_enabled_modules_check
  check (enabled_modules <@ array['pedidos','mesas','encargos','inventario','gastos','notas']::text[]);

update public.business_members set permissions=permissions||'{"scheduled_orders.write":true}'::jsonb
  where coalesce((permissions->>'business.configure')::boolean,false);

alter table public.business_products add column category text check (char_length(trim(category)) between 1 and 40);

create function public.set_business_product_category(p_business_id uuid,p_product_id uuid,p_category text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'catalog.manage') then raise exception 'Permiso de catálogo requerido' using errcode='42501'; end if;
  update public.business_products set category=nullif(trim(p_category),''),updated_at=now() where id=p_product_id and business_id=p_business_id;
  if not found then raise exception 'Producto no encontrado' using errcode='P0002'; end if;
end;
$$;
revoke all on function public.set_business_product_category(uuid,uuid,text) from public,anon;
grant execute on function public.set_business_product_category(uuid,uuid,text) to authenticated;

create table public.business_scheduled_orders (
  id uuid primary key,
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  number integer not null,
  customer_name text not null check (char_length(trim(customer_name)) between 1 and 120),
  customer_phone text not null default '' check (char_length(customer_phone) <= 40),
  due_date date not null,
  due_time time not null,
  note text not null default '' check (char_length(note) <= 500),
  items jsonb not null check (jsonb_typeof(items)='array' and jsonb_array_length(items) between 1 and 100),
  total_minor_units text not null check (total_minor_units ~ '^[1-9][0-9]*$'),
  advance_minor_units text not null check (advance_minor_units ~ '^(0|[1-9][0-9]*)  status text not null default 'pending' check (status in ('pending','delivered')),
  created_by uuid not null references auth.users(id),
  device_id text not null,
  created_at timestamptz not null default now(),
  delivery_operation_id uuid unique,
  delivered_by uuid references auth.users(id),
  delivered_at timestamptz,
  unique (business_id, number)
);
alter table public.business_scheduled_orders enable row level security;
revoke all on public.business_scheduled_orders from public,anon,authenticated;
create index business_scheduled_orders_due_idx on public.business_scheduled_orders(business_id,status,due_date,due_time);

-- p_items is [{"product_id","quantity"}]; names and prices are taken from the catalog and kept.
create function public.create_business_scheduled_order(
  p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_customer_name text,p_customer_phone text,
  p_due_date date,p_due_time time,p_items jsonb,p_advance text,p_cash_operation_id uuid,p_note text,p_method text default 'efectivo'
) returns public.business_scheduled_orders language plpgsql security definer set search_path = '' as $$
declare created public.business_scheduled_orders; business public.test_businesses; register_id uuid;
  lines jsonb; total numeric; next_number integer;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'scheduled_orders.write') then raise exception 'Permiso para registrar encargos requerido' using errcode='42501'; end if;
  select * into business from public.test_businesses where id=p_business_id for update;
  if not ('encargos'=any(business.enabled_modules)) then raise exception 'Encargos está desactivado' using errcode='55000'; end if;
  select * into created from public.business_scheduled_orders where id=p_operation_id and business_id=p_business_id;
  if found then return created; end if;
  if (p_due_date+p_due_time) <= (now() at time zone business.time_zone) then raise exception 'La hora de entrega ya pasó'; end if;
  select jsonb_agg(jsonb_build_object('product_id',p.id,'name',p.name,'quantity',i.quantity,'unit_price_minor_units',p.price_minor_units) order by p.name),
      sum(p.price_minor_units::numeric*i.quantity)
    into lines,total
    from jsonb_to_recordset(p_items) as i(product_id uuid,quantity integer)
    join public.business_products p on p.id=i.product_id and p.business_id=p_business_id and p.active and p.sale_mode='quantity'
    where i.quantity between 1 and 999;
  if coalesce(jsonb_array_length(lines),0)<>jsonb_array_length(p_items) or coalesce(total,0)<=0 then raise exception 'Productos inválidos'; end if;
  if p_advance !~ '^(0|[1-9][0-9]*)$' or char_length(p_advance)>30 or p_advance::numeric>total then raise exception 'El anticipo no puede superar el total'; end if;
  perform public.assert_business_payment_method(p_business_id,p_method);
  select coalesce(max(number),0)+1 into next_number from public.business_scheduled_orders where business_id=p_business_id;
  if p_advance::numeric>0 and p_method='efectivo' then
    select id into register_id from public.business_cash_registers where business_id=p_business_id and status='open';
    if register_id is null then raise exception 'Abre la caja para recibir el anticipo'; end if;
    perform public.create_business_cash_movement(p_cash_operation_id,p_business_id,register_id,p_device_id,p_actor_id,'in',p_advance,
      'Anticipo E-'||lpad(next_number::text,3,'0')||' · '||trim(p_customer_name),now());
  end if;
  insert into public.business_scheduled_orders(id,business_id,number,customer_name,customer_phone,due_date,due_time,note,items,total_minor_units,advance_minor_units,advance_method,created_by,device_id)
    values(p_operation_id,p_business_id,next_number,trim(p_customer_name),trim(p_customer_phone),p_due_date,p_due_time,trim(p_note),lines,total::text,p_advance,p_method,p_actor_id,p_device_id)
    returning * into created;
  return created;
end;
$$;
revoke all on function public.create_business_scheduled_order(uuid,uuid,text,uuid,text,text,date,time,jsonb,text,uuid,text,text) from public,anon;
grant execute on function public.create_business_scheduled_order(uuid,uuid,text,uuid,text,text,date,time,jsonb,text,uuid,text,text) to authenticated;

create function public.deliver_business_scheduled_order(
  p_operation_id uuid,p_business_id uuid,p_order_id uuid,p_device_id text,p_actor_id uuid,p_cash_operation_id uuid,p_method text default 'efectivo'
) returns public.business_scheduled_orders language plpgsql security definer set search_path = '' as $$
declare target public.business_scheduled_orders; register_id uuid; balance numeric;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'scheduled_orders.write') then raise exception 'Permiso para entregar encargos requerido' using errcode='42501'; end if;
  select * into target from public.business_scheduled_orders where id=p_order_id and business_id=p_business_id for update;
  if not found then raise exception 'Encargo no encontrado' using errcode='P0002'; end if;
  if target.status='delivered' then
    if target.delivery_operation_id=p_operation_id then return target; end if;
    raise exception 'El encargo ya fue entregado' using errcode='23505';
  end if;
  balance:=target.total_minor_units::numeric-target.advance_minor_units::numeric;
  perform public.assert_business_payment_method(p_business_id,p_method);
  if balance>0 and p_method='efectivo' then
    select id into register_id from public.business_cash_registers where business_id=p_business_id and status='open';
    if register_id is null then raise exception 'Abre la caja para cobrar el saldo'; end if;
    perform public.create_business_cash_movement(p_cash_operation_id,p_business_id,register_id,p_device_id,p_actor_id,'in',balance::text,
      'Saldo E-'||lpad(target.number::text,3,'0')||' · '||target.customer_name,now());
  end if;
  update public.business_scheduled_orders set status='delivered',delivery_operation_id=p_operation_id,delivered_by=p_actor_id,delivered_at=now(),
      balance_method=case when balance>0 then p_method end
    where id=p_order_id returning * into target;
  return target;
end;
$$;
revoke all on function public.deliver_business_scheduled_order(uuid,uuid,uuid,text,uuid,uuid,text) from public,anon;
grant execute on function public.deliver_business_scheduled_order(uuid,uuid,uuid,text,uuid,uuid,text) to authenticated;

-- Everything still to deliver, plus what was delivered today.
create function public.list_business_scheduled_orders(p_business_id uuid)
returns setof public.business_scheduled_orders language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'scheduled_orders.write') then raise exception 'Permiso para consultar encargos requerido' using errcode='42501'; end if;
  return query select o.* from public.business_scheduled_orders o join public.test_businesses b on b.id=o.business_id
    where o.business_id=p_business_id and (o.status='pending' or (o.delivered_at at time zone b.time_zone)::date=(now() at time zone b.time_zone)::date)
    order by o.due_date,o.due_time,o.number;
end;
$$;
revoke all on function public.list_business_scheduled_orders(uuid) from public,anon;
grant execute on function public.list_business_scheduled_orders(uuid) to authenticated;


create or replace function public.create_test_business(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare business_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if char_length(trim(p_name)) not between 1 and 120 then raise exception 'Nombre inválido'; end if;
  insert into public.test_businesses(name, created_by) values (trim(p_name), auth.uid()) returning id into business_id;
  insert into public.business_members(business_id,user_id,can_write,permissions)
    values (business_id,auth.uid(),true,'{"business.configure":true,"team.manage":true,"catalog.manage":true,"orders.write":true,"tables.write":true,"inventory.write":true,"expenses.write":true,"notes.write":true,"devices.authorize":true,"devices.revoke":true,"operations.review":true,"cash.open":true,"cash.collect":true,"inventory.adjust":true,"costs.read":true,"scheduled_orders.write":true}'::jsonb);
  return business_id;
end;
$$;

create or replace function public.set_business_member_permissions(p_business_id uuid,p_user_id uuid,p_permissions jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'team.manage') then raise exception 'Team permission required' using errcode='42501'; end if;
  if jsonb_typeof(p_permissions)<>'object' or exists(select 1 from jsonb_each(p_permissions) permission where permission.key not in ('business.configure','team.manage','catalog.manage','orders.write','tables.write','inventory.write','inventory.adjust','expenses.write','notes.write','devices.authorize','devices.revoke','operations.review','cash.open','cash.collect','costs.read','scheduled_orders.write') or jsonb_typeof(permission.value)<>'boolean') then raise exception 'Permisos inválidos'; end if;
  update public.business_members set permissions=p_permissions,can_write=coalesce((p_permissions->>'orders.write')::boolean,false) where business_id=p_business_id and user_id=p_user_id;
  if not found then raise exception 'La persona no pertenece al negocio'; end if;
end;
$$;

create or replace function public.update_business_configuration(
  p_business_id uuid,p_name text,p_accent text,p_currency text,p_locale text,p_time_zone text,p_day_start time,p_enabled_modules text[],
  p_margin_hours integer,p_hard_limit_hours integer,p_cash_mode text,p_counter_timing text,p_takeout_timing text,p_refund_mode text,
  p_counter_service_tracking boolean,p_takeout_service_tracking boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare current_business public.test_businesses; sensitive_change boolean;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if char_length(trim(p_name)) not between 1 and 120
    or p_accent not in ('cuaderno','terracota','salvia','porcelana','pizarra','ciruela','mostaza','bruma','lino','nube','rosa','menta')
    or p_currency !~ '^[A-Z]{3}$'
    or p_locale not in ('es-CO','es-MX','es-ES','en-US') or not exists(select 1 from pg_catalog.pg_timezone_names where name=p_time_zone)
    or not (p_enabled_modules <@ array['pedidos','mesas','encargos','inventario','gastos','notas']::text[])
    or ('encargos'=any(p_enabled_modules) and not ('pedidos'=any(p_enabled_modules)))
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

create or replace function public.update_business_setup(
  p_business_id uuid,p_name text,p_accent text,p_currency text,p_locale text,
  p_time_zone text,p_day_start time,p_enabled_modules text[]
) returns void language plpgsql security definer set search_path = '' as $$
declare current_business public.test_businesses;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if char_length(trim(p_name)) not between 1 and 120 then raise exception 'Nombre inválido'; end if;
  if p_accent not in ('cuaderno','terracota','salvia','porcelana','pizarra','ciruela','mostaza','bruma','lino','nube','rosa','menta') then raise exception 'Acento inválido'; end if;
  if p_currency !~ '^[A-Z]{3}$' then raise exception 'Moneda inválida'; end if;
  if p_locale not in ('es-CO','es-MX','es-ES','en-US') then raise exception 'Formato regional inválido'; end if;
  if not exists(select 1 from pg_catalog.pg_timezone_names where name=p_time_zone) then raise exception 'Zona horaria inválida'; end if;
  if not (p_enabled_modules <@ array['pedidos','mesas','encargos','inventario','gastos','notas']::text[]) then raise exception 'Módulo inválido'; end if;
  if 'encargos'=any(p_enabled_modules) and not ('pedidos'=any(p_enabled_modules)) then raise exception 'Encargos requiere Pedidos'; end if;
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
),
  advance_method text not null default 'efectivo' check (advance_method in ('efectivo','nequi','breb','tarjeta')),
  balance_method text check (balance_method in ('efectivo','nequi','breb','tarjeta')),
  status text not null default 'pending' check (status in ('pending','delivered')),
  created_by uuid not null references auth.users(id),
  device_id text not null,
  created_at timestamptz not null default now(),
  delivery_operation_id uuid unique,
  delivered_by uuid references auth.users(id),
  delivered_at timestamptz,
  unique (business_id, number)
);
alter table public.business_scheduled_orders enable row level security;
revoke all on public.business_scheduled_orders from public,anon,authenticated;
create index business_scheduled_orders_due_idx on public.business_scheduled_orders(business_id,status,due_date,due_time);

-- p_items is [{"product_id","quantity"}]; names and prices are taken from the catalog and kept.
create function public.create_business_scheduled_order(
  p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_customer_name text,p_customer_phone text,
  p_due_date date,p_due_time time,p_items jsonb,p_advance text,p_cash_operation_id uuid,p_note text,p_method text default 'efectivo'
) returns public.business_scheduled_orders language plpgsql security definer set search_path = '' as $$
declare created public.business_scheduled_orders; business public.test_businesses; register_id uuid;
  lines jsonb; total numeric; next_number integer;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'scheduled_orders.write') then raise exception 'Permiso para registrar encargos requerido' using errcode='42501'; end if;
  select * into business from public.test_businesses where id=p_business_id for update;
  if not ('encargos'=any(business.enabled_modules)) then raise exception 'Encargos está desactivado' using errcode='55000'; end if;
  select * into created from public.business_scheduled_orders where id=p_operation_id and business_id=p_business_id;
  if found then return created; end if;
  if (p_due_date+p_due_time) <= (now() at time zone business.time_zone) then raise exception 'La hora de entrega ya pasó'; end if;
  select jsonb_agg(jsonb_build_object('product_id',p.id,'name',p.name,'quantity',i.quantity,'unit_price_minor_units',p.price_minor_units) order by p.name),
      sum(p.price_minor_units::numeric*i.quantity)
    into lines,total
    from jsonb_to_recordset(p_items) as i(product_id uuid,quantity integer)
    join public.business_products p on p.id=i.product_id and p.business_id=p_business_id and p.active and p.sale_mode='quantity'
    where i.quantity between 1 and 999;
  if coalesce(jsonb_array_length(lines),0)<>jsonb_array_length(p_items) or coalesce(total,0)<=0 then raise exception 'Productos inválidos'; end if;
  if p_advance !~ '^(0|[1-9][0-9]*)$' or char_length(p_advance)>30 or p_advance::numeric>total then raise exception 'El anticipo no puede superar el total'; end if;
  perform public.assert_business_payment_method(p_business_id,p_method);
  select coalesce(max(number),0)+1 into next_number from public.business_scheduled_orders where business_id=p_business_id;
  if p_advance::numeric>0 and p_method='efectivo' then
    select id into register_id from public.business_cash_registers where business_id=p_business_id and status='open';
    if register_id is null then raise exception 'Abre la caja para recibir el anticipo'; end if;
    perform public.create_business_cash_movement(p_cash_operation_id,p_business_id,register_id,p_device_id,p_actor_id,'in',p_advance,
      'Anticipo E-'||lpad(next_number::text,3,'0')||' · '||trim(p_customer_name),now());
  end if;
  insert into public.business_scheduled_orders(id,business_id,number,customer_name,customer_phone,due_date,due_time,note,items,total_minor_units,advance_minor_units,advance_method,created_by,device_id)
    values(p_operation_id,p_business_id,next_number,trim(p_customer_name),trim(p_customer_phone),p_due_date,p_due_time,trim(p_note),lines,total::text,p_advance,p_method,p_actor_id,p_device_id)
    returning * into created;
  return created;
end;
$$;
revoke all on function public.create_business_scheduled_order(uuid,uuid,text,uuid,text,text,date,time,jsonb,text,uuid,text,text) from public,anon;
grant execute on function public.create_business_scheduled_order(uuid,uuid,text,uuid,text,text,date,time,jsonb,text,uuid,text,text) to authenticated;

create function public.deliver_business_scheduled_order(
  p_operation_id uuid,p_business_id uuid,p_order_id uuid,p_device_id text,p_actor_id uuid,p_cash_operation_id uuid,p_method text default 'efectivo'
) returns public.business_scheduled_orders language plpgsql security definer set search_path = '' as $$
declare target public.business_scheduled_orders; register_id uuid; balance numeric;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'scheduled_orders.write') then raise exception 'Permiso para entregar encargos requerido' using errcode='42501'; end if;
  select * into target from public.business_scheduled_orders where id=p_order_id and business_id=p_business_id for update;
  if not found then raise exception 'Encargo no encontrado' using errcode='P0002'; end if;
  if target.status='delivered' then
    if target.delivery_operation_id=p_operation_id then return target; end if;
    raise exception 'El encargo ya fue entregado' using errcode='23505';
  end if;
  balance:=target.total_minor_units::numeric-target.advance_minor_units::numeric;
  perform public.assert_business_payment_method(p_business_id,p_method);
  if balance>0 and p_method='efectivo' then
    select id into register_id from public.business_cash_registers where business_id=p_business_id and status='open';
    if register_id is null then raise exception 'Abre la caja para cobrar el saldo'; end if;
    perform public.create_business_cash_movement(p_cash_operation_id,p_business_id,register_id,p_device_id,p_actor_id,'in',balance::text,
      'Saldo E-'||lpad(target.number::text,3,'0')||' · '||target.customer_name,now());
  end if;
  update public.business_scheduled_orders set status='delivered',delivery_operation_id=p_operation_id,delivered_by=p_actor_id,delivered_at=now(),
      balance_method=case when balance>0 then p_method end
    where id=p_order_id returning * into target;
  return target;
end;
$$;
revoke all on function public.deliver_business_scheduled_order(uuid,uuid,uuid,text,uuid,uuid,text) from public,anon;
grant execute on function public.deliver_business_scheduled_order(uuid,uuid,uuid,text,uuid,uuid,text) to authenticated;

-- Everything still to deliver, plus what was delivered today.
create function public.list_business_scheduled_orders(p_business_id uuid)
returns setof public.business_scheduled_orders language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'scheduled_orders.write') then raise exception 'Permiso para consultar encargos requerido' using errcode='42501'; end if;
  return query select o.* from public.business_scheduled_orders o join public.test_businesses b on b.id=o.business_id
    where o.business_id=p_business_id and (o.status='pending' or (o.delivered_at at time zone b.time_zone)::date=(now() at time zone b.time_zone)::date)
    order by o.due_date,o.due_time,o.number;
end;
$$;
revoke all on function public.list_business_scheduled_orders(uuid) from public,anon;
grant execute on function public.list_business_scheduled_orders(uuid) to authenticated;


create or replace function public.create_test_business(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare business_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if char_length(trim(p_name)) not between 1 and 120 then raise exception 'Nombre inválido'; end if;
  insert into public.test_businesses(name, created_by) values (trim(p_name), auth.uid()) returning id into business_id;
  insert into public.business_members(business_id,user_id,can_write,permissions)
    values (business_id,auth.uid(),true,'{"business.configure":true,"team.manage":true,"catalog.manage":true,"orders.write":true,"tables.write":true,"inventory.write":true,"expenses.write":true,"notes.write":true,"devices.authorize":true,"devices.revoke":true,"operations.review":true,"cash.open":true,"cash.collect":true,"inventory.adjust":true,"costs.read":true,"scheduled_orders.write":true}'::jsonb);
  return business_id;
end;
$$;

create or replace function public.set_business_member_permissions(p_business_id uuid,p_user_id uuid,p_permissions jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'team.manage') then raise exception 'Team permission required' using errcode='42501'; end if;
  if jsonb_typeof(p_permissions)<>'object' or exists(select 1 from jsonb_each(p_permissions) permission where permission.key not in ('business.configure','team.manage','catalog.manage','orders.write','tables.write','inventory.write','inventory.adjust','expenses.write','notes.write','devices.authorize','devices.revoke','operations.review','cash.open','cash.collect','costs.read','scheduled_orders.write') or jsonb_typeof(permission.value)<>'boolean') then raise exception 'Permisos inválidos'; end if;
  update public.business_members set permissions=p_permissions,can_write=coalesce((p_permissions->>'orders.write')::boolean,false) where business_id=p_business_id and user_id=p_user_id;
  if not found then raise exception 'La persona no pertenece al negocio'; end if;
end;
$$;

create or replace function public.update_business_configuration(
  p_business_id uuid,p_name text,p_accent text,p_currency text,p_locale text,p_time_zone text,p_day_start time,p_enabled_modules text[],
  p_margin_hours integer,p_hard_limit_hours integer,p_cash_mode text,p_counter_timing text,p_takeout_timing text,p_refund_mode text,
  p_counter_service_tracking boolean,p_takeout_service_tracking boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare current_business public.test_businesses; sensitive_change boolean;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if char_length(trim(p_name)) not between 1 and 120
    or p_accent not in ('cuaderno','terracota','salvia','porcelana','pizarra','ciruela','mostaza','bruma','lino','nube','rosa','menta')
    or p_currency !~ '^[A-Z]{3}$'
    or p_locale not in ('es-CO','es-MX','es-ES','en-US') or not exists(select 1 from pg_catalog.pg_timezone_names where name=p_time_zone)
    or not (p_enabled_modules <@ array['pedidos','mesas','encargos','inventario','gastos','notas']::text[])
    or ('encargos'=any(p_enabled_modules) and not ('pedidos'=any(p_enabled_modules)))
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

create or replace function public.update_business_setup(
  p_business_id uuid,p_name text,p_accent text,p_currency text,p_locale text,
  p_time_zone text,p_day_start time,p_enabled_modules text[]
) returns void language plpgsql security definer set search_path = '' as $$
declare current_business public.test_businesses;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if char_length(trim(p_name)) not between 1 and 120 then raise exception 'Nombre inválido'; end if;
  if p_accent not in ('cuaderno','terracota','salvia','porcelana','pizarra','ciruela','mostaza','bruma','lino','nube','rosa','menta') then raise exception 'Acento inválido'; end if;
  if p_currency !~ '^[A-Z]{3}$' then raise exception 'Moneda inválida'; end if;
  if p_locale not in ('es-CO','es-MX','es-ES','en-US') then raise exception 'Formato regional inválido'; end if;
  if not exists(select 1 from pg_catalog.pg_timezone_names where name=p_time_zone) then raise exception 'Zona horaria inválida'; end if;
  if not (p_enabled_modules <@ array['pedidos','mesas','encargos','inventario','gastos','notas']::text[]) then raise exception 'Módulo inválido'; end if;
  if 'encargos'=any(p_enabled_modules) and not ('pedidos'=any(p_enabled_modules)) then raise exception 'Encargos requiere Pedidos'; end if;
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
