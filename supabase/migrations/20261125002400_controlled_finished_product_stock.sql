create unique index business_inventory_controlled_product_idx
  on public.business_inventory_items(business_id,product_id)
  where item_kind='product' and active and product_id is not null;

alter table public.business_inventory_items
  add constraint controlled_product_uses_unit check(item_kind<>'product' or base_unit='unit');

create or replace function public.create_business_inventory_item(p_business_id uuid,p_name text,p_item_kind text,p_base_unit text,p_product_id uuid default null)
returns public.business_inventory_items language plpgsql security definer set search_path = '' as $$
declare created public.business_inventory_items;
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para operar Inventario requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'inventario'=any(enabled_modules)) then raise exception 'Inventario está desactivado' using errcode='55000'; end if;
  if char_length(trim(p_name)) not between 1 and 120 or p_item_kind not in ('ingredient','product') or p_base_unit not in ('mg','g','kg','ml','l','unit') then raise exception 'Artículo de inventario inválido'; end if;
  if p_item_kind='product' and (p_base_unit<>'unit' or p_product_id is null or not exists(select 1 from public.business_products where id=p_product_id and business_id=p_business_id and sale_mode='quantity')) then raise exception 'Solo se controlan productos del catálogo vendidos por unidad'; end if;
  if p_product_id is not null and not exists(select 1 from public.business_products where id=p_product_id and business_id=p_business_id) then raise exception 'El producto pertenece a otro negocio'; end if;
  insert into public.business_inventory_items(business_id,name,item_kind,base_unit,product_id,created_by)
    values(p_business_id,trim(p_name),p_item_kind,p_base_unit,p_product_id,auth.uid()) returning * into created;
  return created;
end;
$$;
revoke all on function public.create_business_inventory_item(uuid,text,text,text,uuid) from public,anon;
grant execute on function public.create_business_inventory_item(uuid,text,text,text,uuid) to authenticated;

create table public.business_inventory_device_allocations(
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  item_id uuid not null references public.business_inventory_items(id) on delete cascade,
  device_id text not null,
  assigned_quantity numeric(24,6) not null default 0 check(assigned_quantity>=0),
  used_quantity numeric(24,6) not null default 0 check(used_quantity>=0),
  reserved_quantity numeric(24,6) not null default 0 check(reserved_quantity>=0),
  updated_at timestamptz not null default now(),
  primary key(item_id,device_id),
  foreign key(business_id,item_id) references public.business_inventory_items(business_id,id) on delete cascade
);
alter table public.business_inventory_device_allocations enable row level security;
revoke all on public.business_inventory_device_allocations from public,anon,authenticated;

create table public.business_account_item_inventory(
  item_id uuid primary key references public.business_account_items(id) on delete cascade,
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  inventory_item_id uuid not null references public.business_inventory_items(id),
  device_id text not null,
  reserved_quantity numeric(24,6) not null default 0 check(reserved_quantity>=0),
  consumed_quantity numeric(24,6) not null default 0 check(consumed_quantity>=0)
);
alter table public.business_account_item_inventory enable row level security;
revoke all on public.business_account_item_inventory from public,anon,authenticated;
alter table public.business_account_items add column created_device_id text;

create function public.set_business_inventory_device_allocations(p_business_id uuid,p_item_id uuid,p_allocations jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare item public.business_inventory_items; allocation jsonb; allocation_sum numeric; existing public.business_inventory_device_allocations;
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para operar Inventario requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'inventario'=any(enabled_modules)) then raise exception 'Inventario está desactivado' using errcode='55000'; end if;
  perform 1 from public.test_businesses where id=p_business_id for update;
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para operar Inventario requerido' using errcode='42501'; end if;
  perform public.assert_business_devices_synced(p_business_id);
  select * into item from public.business_inventory_items where id=p_item_id and business_id=p_business_id and active and item_kind='product' for update;
  if not found then raise exception 'Producto controlado no encontrado'; end if;
  if p_allocations is null or jsonb_typeof(p_allocations)<>'array' or exists(select 1 from jsonb_array_elements(p_allocations) a where jsonb_typeof(a)<>'object' or a->>'device_id' is null or coalesce(a->>'quantity','') !~ '^(0|[1-9][0-9]*)$') then raise exception 'Distribución de cupos inválida'; end if;
  if exists(select 1 from (select a->>'device_id' device_id,count(*) n from jsonb_array_elements(p_allocations) a group by 1) d where d.n>1) then raise exception 'Un celular aparece más de una vez'; end if;
  for allocation in select value from jsonb_array_elements(p_allocations) loop
    if not exists(select 1 from public.business_devices d where d.business_id=p_business_id and d.device_id=allocation->>'device_id' and d.status='authorized' and d.expires_at>now()) then raise exception 'Solo se asignan cupos a celulares autorizados y vigentes'; end if;
    select * into existing from public.business_inventory_device_allocations where item_id=p_item_id and device_id=allocation->>'device_id' for update;
    if found and (allocation->>'quantity')::numeric < existing.used_quantity+existing.reserved_quantity then raise exception 'El cupo no puede ser menor a cantidades usadas o reservadas'; end if;
    insert into public.business_inventory_device_allocations(business_id,item_id,device_id,assigned_quantity)
      values(p_business_id,p_item_id,allocation->>'device_id',(allocation->>'quantity')::numeric)
      on conflict(item_id,device_id) do update set assigned_quantity=excluded.assigned_quantity,updated_at=now();
  end loop;
  update public.business_inventory_device_allocations d set assigned_quantity=d.used_quantity+d.reserved_quantity,updated_at=now()
    where d.item_id=p_item_id and not exists(select 1 from jsonb_array_elements(p_allocations) a where a->>'device_id'=d.device_id);
  select coalesce(sum(assigned_quantity-used_quantity),0) into allocation_sum from public.business_inventory_device_allocations where item_id=p_item_id;
  if allocation_sum>item.quantity_on_hand then raise exception 'Los cupos superan las existencias disponibles'; end if;
end;
$$;
revoke all on function public.set_business_inventory_device_allocations(uuid,uuid,jsonb) from public,anon;
grant execute on function public.set_business_inventory_device_allocations(uuid,uuid,jsonb) to authenticated;

create function public.allocate_business_inventory_equally(p_business_id uuid,p_item_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare item public.business_inventory_items; total_devices integer; per_device numeric;
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para operar Inventario requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'inventario'=any(enabled_modules)) then raise exception 'Inventario está desactivado' using errcode='55000'; end if;
  perform 1 from public.test_businesses where id=p_business_id for update;
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para operar Inventario requerido' using errcode='42501'; end if;
  perform public.assert_business_devices_synced(p_business_id);
  select * into item from public.business_inventory_items where id=p_item_id and business_id=p_business_id and active and item_kind='product' for update;
  if not found then raise exception 'Producto controlado no encontrado'; end if;
  select count(*) into total_devices from public.business_devices where business_id=p_business_id and status='authorized' and expires_at>now();
  if total_devices=0 then raise exception 'No hay celulares autorizados'; end if;
  per_device:=floor(item.quantity_on_hand/total_devices);
  update public.business_inventory_device_allocations set assigned_quantity=used_quantity+reserved_quantity where item_id=p_item_id;
  insert into public.business_inventory_device_allocations(business_id,item_id,device_id,assigned_quantity)
    select p_business_id,p_item_id,d.device_id,per_device from public.business_devices d where d.business_id=p_business_id and d.status='authorized' and d.expires_at>now()
    on conflict(item_id,device_id) do update set assigned_quantity=greatest(business_inventory_device_allocations.used_quantity+business_inventory_device_allocations.reserved_quantity,excluded.assigned_quantity),updated_at=now();
end;
$$;
revoke all on function public.allocate_business_inventory_equally(uuid,uuid) from public,anon;
grant execute on function public.allocate_business_inventory_equally(uuid,uuid) to authenticated;

create function public.list_business_inventory_device_allocations(p_business_id uuid)
returns table(item_id uuid,item_name text,product_id uuid,device_id text,device_name text,assigned_quantity numeric,used_quantity numeric,reserved_quantity numeric,available_quantity numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para consultar Inventario requerido' using errcode='42501'; end if;
  return query select i.id,i.name,i.product_id,d.device_id,d.name,coalesce(a.assigned_quantity,0),coalesce(a.used_quantity,0),coalesce(a.reserved_quantity,0),coalesce(a.assigned_quantity-a.used_quantity-a.reserved_quantity,0)
    from public.business_inventory_items i join public.business_devices d on d.business_id=i.business_id and d.status='authorized' and d.expires_at>now()
    left join public.business_inventory_device_allocations a on a.item_id=i.id and a.device_id=d.device_id
    where i.business_id=p_business_id and i.active and i.item_kind='product' order by i.name,d.name;
end;
$$;
revoke all on function public.list_business_inventory_device_allocations(uuid) from public,anon;
grant execute on function public.list_business_inventory_device_allocations(uuid) to authenticated;

create function public.list_business_inventory_sales_capacity(p_business_id uuid,p_device_id text,p_actor_id uuid)
returns table(product_id uuid,available_quantity numeric,reserved_quantity numeric,quantity_on_hand numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'orders.write') then raise exception 'Permiso para consultar cupos de venta requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'inventario'=any(enabled_modules)) then return; end if;
  return query select i.product_id,coalesce(a.assigned_quantity-a.used_quantity-a.reserved_quantity,0),coalesce(a.reserved_quantity,0),i.quantity_on_hand
    from public.business_inventory_items i left join public.business_inventory_device_allocations a on a.item_id=i.id and a.device_id=p_device_id
    where i.business_id=p_business_id and i.item_kind='product' and i.active;
end;
$$;
revoke all on function public.list_business_inventory_sales_capacity(uuid,text,uuid) from public,anon;
grant execute on function public.list_business_inventory_sales_capacity(uuid,text,uuid) to authenticated;

create or replace function public.add_business_account_item(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_account_id uuid,p_product_id uuid,p_quantity integer,p_amount text,p_delivered boolean default true)
returns public.business_account_items language plpgsql security definer set search_path = '' as $$
declare product public.business_products; account public.business_accounts; existing public.business_account_items; total numeric; units integer; controlled_item public.business_inventory_items; allocation public.business_inventory_device_allocations; created public.business_account_items;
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
  select * into controlled_item from public.business_inventory_items where business_id=p_business_id and product_id=p_product_id and item_kind='product' and active
    and exists(select 1 from public.test_businesses where id=p_business_id and 'inventario'=any(enabled_modules)) for update;
  if found then
    if product.sale_mode<>'quantity' or controlled_item.base_unit<>'unit' then raise exception 'Solo se controlan existencias unitarias de productos vendidos por cantidad'; end if;
    select * into allocation from public.business_inventory_device_allocations where item_id=controlled_item.id and device_id=p_device_id for update;
    if not found or allocation.assigned_quantity-allocation.used_quantity-allocation.reserved_quantity<units then raise exception 'Este celular agotó su cupo para este producto'; end if;
    if p_delivered then
      if controlled_item.quantity_on_hand<units then raise exception 'No quedan existencias disponibles para entregar'; end if;
      update public.business_inventory_device_allocations set used_quantity=used_quantity+units,updated_at=now() where item_id=controlled_item.id and device_id=p_device_id;
      update public.business_inventory_items set quantity_on_hand=quantity_on_hand-units where id=controlled_item.id;
    else
      update public.business_inventory_device_allocations set reserved_quantity=reserved_quantity+units,updated_at=now() where item_id=controlled_item.id and device_id=p_device_id;
    end if;
  end if;
  insert into public.business_account_items(business_id,account_id,operation_id,product_id,product_name,sale_mode,quantity,unit_price_minor_units,line_total_minor_units,service_status,delivered_quantity,created_by,created_device_id)
    values(p_business_id,p_account_id,p_operation_id,product.id,product.name,product.sale_mode,p_quantity,product.price_minor_units,total::text,case when p_delivered then 'delivered' else 'pending' end,case when p_delivered then units else 0 end,p_actor_id,p_device_id) returning * into created;
  if controlled_item.id is not null then
    insert into public.business_account_item_inventory(item_id,business_id,inventory_item_id,device_id,reserved_quantity,consumed_quantity)
      values(created.id,p_business_id,controlled_item.id,p_device_id,case when p_delivered then 0 else units end,case when p_delivered then units else 0 end);
  end if;
  return created;
end;
$$;
revoke all on function public.add_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer,text,boolean) from public,anon;
grant execute on function public.add_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer,text,boolean) to authenticated;

create or replace function public.record_business_item_service_movement(
  p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_item_id uuid,p_movement text,p_quantity integer,p_recorded_at timestamptz
) returns public.business_account_items language plpgsql security definer set search_path = '' as $$
declare existing public.business_account_item_service_movements; item public.business_account_items; account public.business_accounts; units integer; movement_quantity integer; inventory_link public.business_account_item_inventory; inventory_item public.business_inventory_items;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'orders.write') then raise exception 'Permiso para preparar o entregar productos requerido' using errcode='42501'; end if;
  if p_movement not in ('prepared','delivered') then raise exception 'Movimiento de servicio inválido'; end if;
  select * into existing from public.business_account_item_service_movements where operation_id=p_operation_id;
  if found then
    if existing.business_id=p_business_id and existing.item_id=p_item_id and existing.movement=p_movement and existing.quantity is not distinct from p_quantity then select * into item from public.business_account_items where id=p_item_id; return item; end if;
    raise exception 'Identificador de movimiento de servicio ya usado' using errcode='23505';
  end if;
  select * into item from public.business_account_items where id=p_item_id and business_id=p_business_id;
  if not found then raise exception 'Producto no encontrado' using errcode='P0002'; end if;
  select * into account from public.business_accounts where id=item.account_id and business_id=p_business_id for update;
  if account.status not in ('open','paid') then raise exception 'La cuenta no admite movimientos de atención'; end if;
  if not account.service_tracking_at_open and p_movement='prepared' then raise exception 'El seguimiento de preparación está desactivado para esta cuenta'; end if;
  select * into item from public.business_account_items where id=p_item_id for update;
  units:=coalesce(item.quantity,1);
  if item.sale_mode='amount' then if p_quantity is not null then raise exception 'La venta por importe se prepara y entrega como línea completa'; end if; movement_quantity:=1;
  else
    if p_quantity is not null and p_quantity not between 1 and 100000 then raise exception 'Indica una cantidad válida'; end if;
    movement_quantity:=coalesce(p_quantity,case when p_movement='prepared' then units-item.delivered_quantity-item.ready_quantity else units-item.delivered_quantity end);
    if movement_quantity not between 1 and 100000 then raise exception 'No quedan cantidades por mover'; end if;
  end if;
  if p_movement='prepared' then
    update public.business_account_items set ready_quantity=ready_quantity+movement_quantity where id=p_item_id returning * into item;
  else
    if account.payment_timing_at_open='before_service' and account.status<>'paid' then raise exception 'Cobra la cuenta antes de entregar los productos'; end if;
    select * into inventory_link from public.business_account_item_inventory where item_id=p_item_id for update;
    if found then
      if inventory_link.reserved_quantity<movement_quantity then raise exception 'La venta no tiene existencias suficientes reservadas'; end if;
      select * into inventory_item from public.business_inventory_items where id=inventory_link.inventory_item_id for update;
      update public.business_inventory_device_allocations set reserved_quantity=reserved_quantity-movement_quantity,used_quantity=used_quantity+movement_quantity,updated_at=now()
        where item_id=inventory_item.id and device_id=inventory_link.device_id and reserved_quantity>=movement_quantity;
      if not found or inventory_item.quantity_on_hand<movement_quantity then raise exception 'El cupo reservado ya no está disponible'; end if;
      update public.business_inventory_items set quantity_on_hand=quantity_on_hand-movement_quantity where id=inventory_item.id;
      update public.business_account_item_inventory set reserved_quantity=reserved_quantity-movement_quantity,consumed_quantity=consumed_quantity+movement_quantity where item_id=p_item_id;
    end if;
    update public.business_account_items set ready_quantity=ready_quantity-movement_quantity,delivered_quantity=delivered_quantity+movement_quantity,
      service_status=case when delivered_quantity+movement_quantity>=units then 'delivered' else 'pending' end,
      delivery_operation_id=coalesce(delivery_operation_id,p_operation_id),delivered_at=case when delivered_quantity+movement_quantity>=units then now() else delivered_at end
      where id=p_item_id returning * into item;
    if account.status='paid' and not exists(select 1 from public.business_account_items where account_id=account.id and service_status='pending') then update public.business_accounts set service_status='completed' where id=account.id; end if;
  end if;
  insert into public.business_account_item_service_movements(operation_id,business_id,item_id,movement,quantity,created_by,device_id,recorded_at,time_zone_at_operation,day_start_at_operation,operational_day)
    select p_operation_id,p_business_id,p_item_id,p_movement,p_quantity,p_actor_id,p_device_id,p_recorded_at,b.time_zone,b.operational_day_start,((p_recorded_at at time zone b.time_zone)-b.operational_day_start)::date from public.test_businesses b where b.id=p_business_id;
  return item;
end;
$$;
revoke all on function public.record_business_item_service_movement(uuid,uuid,text,uuid,uuid,text,integer,timestamptz) from public,anon,authenticated;
grant execute on function public.record_business_item_service_movement(uuid,uuid,text,uuid,uuid,text,integer,timestamptz) to authenticated;

create or replace function public.move_business_account_item(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_source_item_id uuid,p_destination_account_id uuid,p_quantity integer default null)
returns public.business_account_item_transfers language plpgsql security definer set search_path = '' as $$
declare existing public.business_account_item_transfers; source_item public.business_account_items; source_account public.business_accounts; destination_account public.business_accounts; moved_amount numeric; destination_item public.business_account_items; original_source_account_id uuid; moved_ready integer; moved_delivered integer; moved_quantity integer; inventory_link public.business_account_item_inventory; moved_consumed integer; moved_reserved integer;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'orders.write') then raise exception 'Permiso para separar cuentas requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'pedidos'=any(enabled_modules) and 'mesas'=any(enabled_modules)) then raise exception 'Mesas requiere Pedidos y debe estar habilitado'; end if;
  select * into existing from public.business_account_item_transfers where operation_id=p_operation_id;
  if found then if existing.business_id=p_business_id then return existing; end if; raise exception 'Identificador de traslado ya usado' using errcode='23505'; end if;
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
  elsif p_quantity is null or p_quantity<1 or p_quantity>source_item.quantity then raise exception 'Indica una cantidad válida para el traslado';
  elsif p_quantity=source_item.quantity then
    moved_amount:=source_item.line_total_minor_units::numeric;
    update public.business_account_items set account_id=p_destination_account_id where id=source_item.id returning * into destination_item;
  else
    moved_quantity:=p_quantity;
    moved_amount:=floor(source_item.line_total_minor_units::numeric*moved_quantity/source_item.quantity);
    moved_ready:=floor(source_item.ready_quantity::numeric*moved_quantity/source_item.quantity);
    moved_delivered:=floor(source_item.delivered_quantity::numeric*moved_quantity/source_item.quantity);
    select * into inventory_link from public.business_account_item_inventory where item_id=source_item.id for update;
    update public.business_account_items set quantity=quantity-moved_quantity,line_total_minor_units=(line_total_minor_units::numeric-moved_amount)::text,
      ready_quantity=ready_quantity-moved_ready,delivered_quantity=delivered_quantity-moved_delivered,
      service_status=case when delivered_quantity-moved_delivered>=quantity-moved_quantity then 'delivered' else 'pending' end
      where id=source_item.id;
    insert into public.business_account_items(business_id,account_id,operation_id,transfer_operation_id,product_id,product_name,sale_mode,quantity,unit_price_minor_units,line_total_minor_units,service_status,ready_quantity,delivered_quantity,created_by,created_at,created_device_id)
      values(source_item.business_id,destination_account.id,source_item.operation_id,p_operation_id,source_item.product_id,source_item.product_name,source_item.sale_mode,moved_quantity,source_item.unit_price_minor_units,moved_amount::text,
        case when moved_delivered>=moved_quantity then 'delivered' else 'pending' end,moved_ready,moved_delivered,source_item.created_by,source_item.created_at,source_item.created_device_id)
      returning * into destination_item;
    if inventory_link.item_id is not null then
      moved_consumed:=moved_delivered;
      moved_reserved:=moved_quantity-moved_consumed;
      if inventory_link.consumed_quantity<moved_consumed or inventory_link.reserved_quantity<moved_reserved then raise exception 'El cupo de Inventario de la línea no coincide con su estado'; end if;
      update public.business_account_item_inventory set reserved_quantity=reserved_quantity-moved_reserved,consumed_quantity=consumed_quantity-moved_consumed where item_id=source_item.id;
      insert into public.business_account_item_inventory(item_id,business_id,inventory_item_id,device_id,reserved_quantity,consumed_quantity)
        values(destination_item.id,p_business_id,inventory_link.inventory_item_id,inventory_link.device_id,moved_reserved,moved_consumed);
    end if;
  end if;
  insert into public.business_account_item_transfers(operation_id,business_id,source_account_id,destination_account_id,source_item_id,destination_item_id,quantity,amount_minor_units,created_by)
    values(p_operation_id,p_business_id,source_account.id,destination_account.id,source_item.id,destination_item.id,p_quantity,moved_amount::text,p_actor_id) returning * into existing;
  return existing;
end;
$$;
revoke all on function public.move_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer) from public,anon;
grant execute on function public.move_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer) to authenticated;
