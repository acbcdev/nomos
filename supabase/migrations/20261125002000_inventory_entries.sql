create table public.business_inventory_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  name text not null check(char_length(trim(name)) between 1 and 120),
  item_kind text not null check(item_kind in ('ingredient','product')),
  base_unit text not null check(base_unit in ('mg','g','kg','ml','l','unit')),
  product_id uuid references public.business_products(id),
  quantity_on_hand numeric(24,6) not null default 0 check(quantity_on_hand>=0),
  active boolean not null default true,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique(business_id,id),
  check((item_kind='ingredient' and product_id is null) or item_kind='product')
);
alter table public.business_inventory_items enable row level security;
revoke all on public.business_inventory_items from public,anon,authenticated;

create table public.business_inventory_movements (
  operation_id uuid primary key,
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  item_id uuid not null references public.business_inventory_items(id),
  movement_kind text not null check(movement_kind in ('purchase','manual_entry')),
  entered_quantity numeric(24,6),
  entered_unit text,
  package_count integer,
  package_content numeric(24,6),
  package_unit text,
  quantity_base numeric(24,6),
  purchase_amount_minor_units text check(purchase_amount_minor_units is null or purchase_amount_minor_units ~ '^(0|[1-9][0-9]*)$'),
  created_by uuid not null references auth.users(id),
  device_id text not null,
  recorded_at timestamptz not null,
  time_zone_at_operation text not null,
  day_start_at_operation time not null,
  operational_day date not null,
  created_at timestamptz not null default now(),
  check((movement_kind='purchase' and package_count is not null and package_count>0) or movement_kind='manual_entry')
);
alter table public.business_inventory_movements enable row level security;
revoke all on public.business_inventory_movements from public,anon,authenticated;
create index business_inventory_movements_item_idx on public.business_inventory_movements(item_id,created_at desc);
create trigger stamp_inventory_movement_operational_day before insert or update of recorded_at on public.business_inventory_movements
  for each row execute function public.stamp_business_operational_day();

create function public.convert_business_inventory_quantity(p_quantity numeric,p_from text,p_to text)
returns numeric language sql immutable set search_path = '' as $$
  select case
    when p_from=p_to then p_quantity
    when p_from in ('mg','g','kg') and p_to in ('mg','g','kg') then p_quantity *
      (case p_from when 'mg' then 0.001 when 'g' then 1 else 1000 end) /
      (case p_to when 'mg' then 0.001 when 'g' then 1 else 1000 end)
    when p_from in ('ml','l') and p_to in ('ml','l') then p_quantity *
      (case p_from when 'ml' then 1 else 1000 end) /
      (case p_to when 'ml' then 1 else 1000 end)
    else null
  end
$$;
revoke all on function public.convert_business_inventory_quantity(numeric,text,text) from public,anon,authenticated;

create table public.business_inventory_presentations(
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  item_id uuid not null references public.business_inventory_items(id) on delete cascade,
  name text not null check(char_length(trim(name)) between 1 and 80),
  package_content numeric(24,6) not null check(package_content>0),
  package_unit text not null check(package_unit in ('mg','g','kg','ml','l','unit')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique(item_id,name)
);
alter table public.business_inventory_presentations enable row level security;
revoke all on public.business_inventory_presentations from public,anon,authenticated;
create function public.save_business_inventory_presentation(p_business_id uuid,p_item_id uuid,p_name text,p_package_content numeric,p_package_unit text)
returns public.business_inventory_presentations language plpgsql security definer set search_path = '' as $$
declare item public.business_inventory_items; created public.business_inventory_presentations;
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para operar Inventario requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'inventario'=any(enabled_modules)) then raise exception 'Inventario está desactivado' using errcode='55000'; end if;
  select * into item from public.business_inventory_items where business_id=p_business_id and id=p_item_id and active;
  if not found or char_length(trim(p_name)) not between 1 and 80 or p_package_content<=0 or p_package_unit not in ('mg','g','kg','ml','l','unit') then raise exception 'Presentación inválida'; end if;
  if public.convert_business_inventory_quantity(p_package_content,p_package_unit,item.base_unit) is null then raise exception 'La unidad de presentación no es compatible'; end if;
  insert into public.business_inventory_presentations(business_id,item_id,name,package_content,package_unit,created_by)
    values(p_business_id,p_item_id,trim(p_name),p_package_content,p_package_unit,auth.uid())
    on conflict(item_id,name) do update set package_content=excluded.package_content,package_unit=excluded.package_unit returning * into created;
  return created;
end;
$$;
revoke all on function public.save_business_inventory_presentation(uuid,uuid,text,numeric,text) from public,anon;
grant execute on function public.save_business_inventory_presentation(uuid,uuid,text,numeric,text) to authenticated;
create function public.list_business_inventory_presentations(p_business_id uuid,p_item_id uuid)
returns setof public.business_inventory_presentations language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para consultar Inventario requerido' using errcode='42501'; end if;
  return query select * from public.business_inventory_presentations where business_id=p_business_id and item_id=p_item_id order by name;
end;
$$;
revoke all on function public.list_business_inventory_presentations(uuid,uuid) from public,anon;
grant execute on function public.list_business_inventory_presentations(uuid,uuid) to authenticated;

create function public.create_business_inventory_item(p_business_id uuid,p_name text,p_item_kind text,p_base_unit text,p_product_id uuid default null)
returns public.business_inventory_items language plpgsql security definer set search_path = '' as $$
declare created public.business_inventory_items;
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para operar Inventario requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'inventario'=any(enabled_modules)) then raise exception 'Inventario está desactivado' using errcode='55000'; end if;
  if char_length(trim(p_name)) not between 1 and 120 or p_item_kind not in ('ingredient','product') or p_base_unit not in ('mg','g','kg','ml','l','unit') then raise exception 'Artículo de inventario inválido'; end if;
  if p_product_id is not null and not exists(select 1 from public.business_products where id=p_product_id and business_id=p_business_id) then raise exception 'El producto pertenece a otro negocio'; end if;
  insert into public.business_inventory_items(business_id,name,item_kind,base_unit,product_id,created_by)
    values(p_business_id,trim(p_name),p_item_kind,p_base_unit,p_product_id,auth.uid()) returning * into created;
  return created;
end;
$$;
revoke all on function public.create_business_inventory_item(uuid,text,text,text,uuid) from public,anon;
grant execute on function public.create_business_inventory_item(uuid,text,text,text,uuid) to authenticated;

create function public.record_business_inventory_entry(
  p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_item_id uuid,p_movement_kind text,
  p_quantity numeric,p_unit text,p_package_count integer,p_package_content numeric,p_package_unit text,p_amount text,p_recorded_at timestamptz
) returns public.business_inventory_movements language plpgsql security definer set search_path = '' as $$
declare item public.business_inventory_items; quantity_base numeric; existing public.business_inventory_movements; created public.business_inventory_movements; entered numeric; unit text;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'inventory.write') then raise exception 'Permiso para operar Inventario requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'inventario'=any(enabled_modules)) then raise exception 'Inventario está desactivado' using errcode='55000'; end if;
  select * into item from public.business_inventory_items where business_id=p_business_id and id=p_item_id and active for update;
  if not found then raise exception 'Artículo no encontrado'; end if;
  if p_movement_kind not in ('purchase','manual_entry') or (p_amount is not null and (p_amount !~ '^(0|[1-9][0-9]*)$' or char_length(p_amount)>30)) then raise exception 'Entrada de Inventario inválida'; end if;
  if p_movement_kind='purchase' then
    if p_package_count is null or p_package_count<1 or (p_package_content is not null and (p_package_content<=0 or p_package_unit is null)) then raise exception 'Presentación de compra incompleta'; end if;
    if p_package_content is not null then
      quantity_base:=public.convert_business_inventory_quantity(p_package_content*p_package_count,p_package_unit,item.base_unit);
      if quantity_base is null then raise exception 'La unidad del paquete no es compatible con la unidad base'; end if;
      entered:=p_package_count*p_package_content;unit:=p_package_unit;
    end if;
  else
    if p_quantity is null or p_quantity<=0 or p_unit is null then raise exception 'Cantidad de entrada inválida'; end if;
    quantity_base:=public.convert_business_inventory_quantity(p_quantity,p_unit,item.base_unit);
    if quantity_base is null then raise exception 'La unidad no es compatible con la unidad base'; end if;
    entered:=p_quantity;unit:=p_unit;
  end if;
  select * into existing from public.business_inventory_movements where operation_id=p_operation_id;
  if found then
    if existing.business_id=p_business_id and existing.item_id=p_item_id and existing.movement_kind=p_movement_kind and existing.entered_quantity is not distinct from entered and existing.entered_unit is not distinct from unit and existing.package_count is not distinct from p_package_count and existing.package_content is not distinct from p_package_content and existing.package_unit is not distinct from p_package_unit and existing.purchase_amount_minor_units is not distinct from p_amount and existing.recorded_at=p_recorded_at then return existing; end if;
    raise exception 'Identificador de entrada ya usado' using errcode='23505';
  end if;
  insert into public.business_inventory_movements(operation_id,business_id,item_id,movement_kind,entered_quantity,entered_unit,package_count,package_content,package_unit,quantity_base,purchase_amount_minor_units,created_by,device_id,recorded_at,time_zone_at_operation,day_start_at_operation,operational_day)
    select p_operation_id,p_business_id,p_item_id,p_movement_kind,entered,unit,p_package_count,p_package_content,p_package_unit,quantity_base,p_amount,p_actor_id,p_device_id,p_recorded_at,b.time_zone,b.operational_day_start,((p_recorded_at at time zone b.time_zone)-b.operational_day_start)::date from public.test_businesses b where b.id=p_business_id returning * into created;
  if quantity_base is not null then update public.business_inventory_items set quantity_on_hand=quantity_on_hand+quantity_base where id=p_item_id; end if;
  return created;
end;
$$;
revoke all on function public.record_business_inventory_entry(uuid,uuid,text,uuid,uuid,text,numeric,text,integer,numeric,text,text,timestamptz) from public,anon;
grant execute on function public.record_business_inventory_entry(uuid,uuid,text,uuid,uuid,text,numeric,text,integer,numeric,text,text,timestamptz) to authenticated;

create function public.list_business_inventory_items(p_business_id uuid)
returns setof public.business_inventory_items language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para consultar Inventario requerido' using errcode='42501'; end if;
  return query select * from public.business_inventory_items where business_id=p_business_id order by name;
end;
$$;
revoke all on function public.list_business_inventory_items(uuid) from public,anon;
grant execute on function public.list_business_inventory_items(uuid) to authenticated;
