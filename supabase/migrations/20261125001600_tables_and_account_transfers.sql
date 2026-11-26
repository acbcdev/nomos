create table public.business_tables (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  status text not null default 'available' check (status in ('available','occupied')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  released_by uuid references auth.users(id),
  released_at timestamptz,
  unique (business_id,name)
);
alter table public.business_tables enable row level security;
revoke all on public.business_tables from anon,authenticated;

alter table public.business_accounts add column table_id uuid references public.business_tables(id);
alter table public.business_account_items add column transfer_operation_id uuid;
alter table public.business_account_items drop constraint business_account_items_operation_id_key;
create unique index business_account_items_original_operation on public.business_account_items(operation_id) where transfer_operation_id is null;
create unique index business_account_items_transfer_operation on public.business_account_items(transfer_operation_id) where transfer_operation_id is not null;

create table public.business_account_item_transfers (
  operation_id uuid primary key,
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  source_account_id uuid not null references public.business_accounts(id),
  destination_account_id uuid not null references public.business_accounts(id),
  source_item_id uuid not null references public.business_account_items(id),
  destination_item_id uuid not null references public.business_account_items(id),
  quantity integer,
  amount_minor_units text not null check (amount_minor_units ~ '^(0|[1-9][0-9]*)$'),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.business_account_item_transfers enable row level security;
revoke all on public.business_account_item_transfers from anon,authenticated;

create function public.prevent_disabling_mesas_with_occupied_tables()
returns trigger language plpgsql set search_path = '' as $$
begin
  if 'mesas'=any(old.enabled_modules) and not ('mesas'=any(new.enabled_modules))
    and exists(select 1 from public.business_tables t where t.business_id=old.id and t.status='occupied') then
    raise exception 'Termina las cuentas y libera las mesas antes de desactivar Mesas' using errcode='55000';
  end if;
  return new;
end;
$$;
create trigger prevent_disabling_mesas_with_occupied_tables before update of enabled_modules on public.test_businesses
for each row execute function public.prevent_disabling_mesas_with_occupied_tables();

create function public.create_business_table(p_business_id uuid,p_name text)
returns public.business_tables language plpgsql security definer set search_path = '' as $$
declare created public.business_tables;
begin
  if not public.member_has_permission(p_business_id,'tables.write') then raise exception 'Permiso para atender mesas requerido' using errcode='42501'; end if;
  if char_length(trim(p_name)) not between 1 and 80 then raise exception 'Nombre de mesa inválido'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'pedidos'=any(enabled_modules) and 'mesas'=any(enabled_modules)) then raise exception 'Mesas requiere Pedidos y debe estar habilitado'; end if;
  insert into public.business_tables(business_id,name,created_by) values(p_business_id,trim(p_name),auth.uid()) returning * into created;
  return created;
end;
$$;
revoke all on function public.create_business_table(uuid,text) from public,anon;
grant execute on function public.create_business_table(uuid,text) to authenticated;

create function public.list_business_tables(p_business_id uuid)
returns setof public.business_tables language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.business_members where business_id=p_business_id and user_id=auth.uid()) then raise exception 'Membresía requerida' using errcode='42501'; end if;
  return query select * from public.business_tables where business_id=p_business_id order by created_at,name;
end;
$$;
revoke all on function public.list_business_tables(uuid) from public,anon;
grant execute on function public.list_business_tables(uuid) to authenticated;

create function public.release_business_table(p_business_id uuid,p_table_id uuid)
returns public.business_tables language plpgsql security definer set search_path = '' as $$
declare table_record public.business_tables;
begin
  if not public.member_has_permission(p_business_id,'tables.write') then raise exception 'Permiso para atender mesas requerido' using errcode='42501'; end if;
  select * into table_record from public.business_tables where id=p_table_id and business_id=p_business_id for update;
  if not found then raise exception 'Mesa no encontrada' using errcode='P0002'; end if;
  if table_record.status='available' then return table_record; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'pedidos'=any(enabled_modules) and 'mesas'=any(enabled_modules)) then raise exception 'Mesas requiere Pedidos y debe estar habilitado'; end if;
  if exists(select 1 from public.business_accounts a where a.table_id=p_table_id and a.status not in ('cancelled') and not (a.status='paid' and a.service_status='completed')) then
    raise exception 'Termina todas las cuentas y entregas antes de liberar la mesa' using errcode='55000';
  end if;
  update public.business_tables set status='available',released_by=auth.uid(),released_at=now() where id=p_table_id returning * into table_record;
  return table_record;
end;
$$;
revoke all on function public.release_business_table(uuid,uuid) from public,anon;
grant execute on function public.release_business_table(uuid,uuid) to authenticated;

drop function public.create_business_account(uuid,uuid,text,uuid,text,text,uuid);
create function public.create_business_account(
  p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_name text,p_service_mode text,
  p_linked_from uuid default null,p_table_id uuid default null
) returns public.business_accounts language plpgsql security definer set search_path = '' as $$
declare current_register public.business_cash_registers; existing public.business_accounts; created public.business_accounts; cash_mode text; payment_timing text; linked_table_id uuid; assigned_table_id uuid; business_modules text[];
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
  select cash_entry_mode,case when p_service_mode='counter' then counter_payment_timing else takeout_payment_timing end,enabled_modules into cash_mode,payment_timing,business_modules from public.test_businesses where id=p_business_id;
  if 'mesas'=any(business_modules) then
    assigned_table_id:=coalesce(p_table_id,linked_table_id);
    if assigned_table_id is not null and not exists(select 1 from public.business_tables t where t.id=assigned_table_id and t.business_id=p_business_id) then raise exception 'Selecciona una mesa del negocio'; end if;
  elsif p_table_id is not null then raise exception 'Mesas no está habilitado';
  end if;
  insert into public.business_accounts(business_id,register_id,opening_operation_id,linked_from,table_id,name,service_mode,cash_entry_mode_at_open,payment_timing_at_open,created_by)
    values(p_business_id,current_register.id,p_operation_id,p_linked_from,assigned_table_id,trim(p_name),p_service_mode,cash_mode,payment_timing,p_actor_id) returning * into created;
  if assigned_table_id is not null then update public.business_tables set status='occupied',released_by=null,released_at=null where id=assigned_table_id; end if;
  return created;
end;
$$;
revoke all on function public.create_business_account(uuid,uuid,text,uuid,text,text,uuid,uuid) from public,anon;
grant execute on function public.create_business_account(uuid,uuid,text,uuid,text,text,uuid,uuid) to authenticated;

create or replace function public.build_business_device_snapshot(p_business_id uuid,p_user_ids uuid[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'business',to_jsonb(b)-'created_by'-'first_amount_at',
    'openCash',(select to_jsonb(c) from public.business_cash_registers c where c.business_id=b.id and c.status='open'),
    'members',coalesce((select jsonb_object_agg(m.user_id::text,m.permissions) from public.business_members m where m.business_id=b.id and m.user_id=any(p_user_ids)),'{}'::jsonb),
    'catalog',coalesce((select jsonb_agg(to_jsonb(p)-'created_at'-'updated_at') from public.business_products p where p.business_id=b.id and p.active),'[]'::jsonb),
    'openAccounts',coalesce((select jsonb_agg(to_jsonb(a)||jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(i) order by i.created_at) from public.business_account_items i where i.account_id=a.id),'[]'::jsonb)) order by a.created_at) from public.business_accounts a where a.business_id=b.id and (a.status='open' or (a.status='paid' and a.service_status='pending'))),'[]'::jsonb),
    'tables',coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at,t.name) from public.business_tables t where t.business_id=b.id),'[]'::jsonb),
    'resources',jsonb_build_object('scope','business','accounts','all-open','tables','all')
  ) from public.test_businesses b where b.id=p_business_id;
$$;

create function public.move_business_account_item(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_source_item_id uuid,p_destination_account_id uuid,p_quantity integer default null)
returns public.business_account_item_transfers language plpgsql security definer set search_path = '' as $$
declare existing public.business_account_item_transfers; source_item public.business_account_items; source_account public.business_accounts; destination_account public.business_accounts; moved_amount numeric; destination_item public.business_account_items; original_source_account_id uuid;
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
    moved_amount:=floor(source_item.line_total_minor_units::numeric*p_quantity/source_item.quantity);
    update public.business_account_items set quantity=quantity-p_quantity,line_total_minor_units=(line_total_minor_units::numeric-moved_amount)::text where id=source_item.id;
    insert into public.business_account_items(business_id,account_id,operation_id,transfer_operation_id,product_id,product_name,sale_mode,quantity,unit_price_minor_units,line_total_minor_units,service_status,created_by,created_at)
      values(source_item.business_id,destination_account.id,source_item.operation_id,p_operation_id,source_item.product_id,source_item.product_name,source_item.sale_mode,p_quantity,source_item.unit_price_minor_units,moved_amount::text,source_item.service_status,source_item.created_by,source_item.created_at)
      returning * into destination_item;
  end if;
  insert into public.business_account_item_transfers(operation_id,business_id,source_account_id,destination_account_id,source_item_id,destination_item_id,quantity,amount_minor_units,created_by)
    values(p_operation_id,p_business_id,source_account.id,destination_account.id,source_item.id,destination_item.id,p_quantity,moved_amount::text,p_actor_id) returning * into existing;
  return existing;
end;
$$;
revoke all on function public.move_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer) from public,anon;
grant execute on function public.move_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer) to authenticated;

create function public.list_business_account_item_transfers(p_business_id uuid)
returns table(operation_id uuid,source_account_id uuid,source_account_name text,destination_account_id uuid,destination_account_name text,source_item_id uuid,destination_item_id uuid,quantity integer,amount_minor_units text,created_by text,created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.business_members where business_id=p_business_id and user_id=auth.uid()) then raise exception 'Membresía requerida' using errcode='42501'; end if;
  return query select t.operation_id,t.source_account_id,s.name,t.destination_account_id,d.name,t.source_item_id,t.destination_item_id,t.quantity,t.amount_minor_units,u.email::text,t.created_at
    from public.business_account_item_transfers t join public.business_accounts s on s.id=t.source_account_id join public.business_accounts d on d.id=t.destination_account_id join auth.users u on u.id=t.created_by
    where t.business_id=p_business_id order by t.created_at desc;
end;
$$;
revoke all on function public.list_business_account_item_transfers(uuid) from public,anon;
grant execute on function public.list_business_account_item_transfers(uuid) to authenticated;

drop function public.list_business_paid_accounts(uuid);
create function public.list_business_paid_accounts(p_business_id uuid)
returns table(id uuid,name text,paid_at timestamptz,table_id uuid) language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.business_members where business_id=p_business_id and user_id=auth.uid()) then raise exception 'Membresía requerida' using errcode='42501'; end if;
  return query select a.id,a.name,a.paid_at,a.table_id from public.business_accounts a where a.business_id=p_business_id and a.status='paid' order by a.paid_at desc limit 50;
end;
$$;
revoke all on function public.list_business_paid_accounts(uuid) from public,anon;
grant execute on function public.list_business_paid_accounts(uuid) to authenticated;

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

create or replace function public.add_business_account_item(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_account_id uuid,p_product_id uuid,p_quantity integer,p_amount text,p_delivered boolean default true)
returns public.business_account_items language plpgsql security definer set search_path = '' as $$
declare product public.business_products; account public.business_accounts; existing public.business_account_items; total numeric;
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
  if p_delivered and account.payment_timing_at_open='before_service' then raise exception 'Cobra la cuenta antes de entregar los productos'; end if;
  select * into product from public.business_products where id=p_product_id and business_id=p_business_id and active;
  if not found then raise exception 'Producto activo no encontrado'; end if;
  if product.sale_mode='quantity' then
    if p_quantity is null or p_quantity not between 1 and 100000 or p_amount is not null then raise exception 'Cantidad inválida'; end if;
    total:=product.price_minor_units::numeric*p_quantity;
  else
    if p_quantity is not null or p_amount is null or p_amount !~ '^(0|[1-9][0-9]*)$' or char_length(p_amount)>30 or p_amount::numeric<=0 then raise exception 'Importe de venta inválido'; end if;
    total:=p_amount::numeric;
  end if;
  if total>999999999999999999999999999999 then raise exception 'Importe supera el máximo'; end if;
  insert into public.business_account_items(business_id,account_id,operation_id,product_id,product_name,sale_mode,quantity,unit_price_minor_units,line_total_minor_units,service_status,created_by)
    values(p_business_id,p_account_id,p_operation_id,product.id,product.name,product.sale_mode,p_quantity,product.price_minor_units,total::text,case when p_delivered then 'delivered' else 'pending' end,p_actor_id) returning * into existing;
  return existing;
end;
$$;
revoke all on function public.add_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer,text,boolean) from public,anon;
grant execute on function public.add_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer,text,boolean) to authenticated;
