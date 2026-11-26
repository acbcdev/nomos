create table public.business_product_recipe_links(
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  product_id uuid not null references public.business_products(id) on delete cascade,
  recipe_id uuid not null,
  created_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now(),
  primary key(business_id,product_id)
);
alter table public.business_product_recipe_links enable row level security;
revoke all on public.business_product_recipe_links from public,anon,authenticated;

create table public.business_recipe_consumption_counters(
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  recipe_id uuid not null,
  recipe_version integer not null,
  position integer not null,
  inventory_item_id uuid not null references public.business_inventory_items(id),
  yield_quantity numeric(24,6) not null,
  recipe_total_base_quantity numeric(24,6) not null,
  reserved_units integer not null default 0 check(reserved_units>=0),
  reserved_quantity numeric(24,6) not null default 0 check(reserved_quantity>=0),
  consumed_units integer not null default 0 check(consumed_units>=0),
  consumed_quantity numeric(24,6) not null default 0 check(consumed_quantity>=0),
  primary key(business_id,recipe_id,recipe_version,position)
);
alter table public.business_recipe_consumption_counters enable row level security;
revoke all on public.business_recipe_consumption_counters from public,anon,authenticated;

create table public.business_account_item_recipe_usage(
  item_id uuid primary key references public.business_account_items(id) on delete cascade,
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  product_id uuid not null references public.business_products(id),
  recipe_id uuid not null,
  recipe_version integer not null,
  device_id text not null,
  output_quantity integer not null,
  reserved_units integer not null default 0 check(reserved_units>=0),
  consumed_units integer not null default 0 check(consumed_units>=0),
  yield_quantity numeric(24,6) not null
);
alter table public.business_account_item_recipe_usage enable row level security;
revoke all on public.business_account_item_recipe_usage from public,anon,authenticated;

create table public.business_account_item_recipe_components(
  item_id uuid not null references public.business_account_items(id) on delete cascade,
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  recipe_id uuid not null,
  recipe_version integer not null,
  position integer not null,
  inventory_item_id uuid not null references public.business_inventory_items(id),
  device_id text not null,
  ingredient_name text not null,
  inventory_base_unit text not null,
  recipe_total_base_quantity numeric(24,6) not null,
  yield_quantity numeric(24,6) not null,
  per_product_base_quantity numeric(24,6) not null,
  reserved_quantity numeric(24,6) not null default 0 check(reserved_quantity>=0),
  consumed_quantity numeric(24,6) not null default 0 check(consumed_quantity>=0),
  primary key(item_id,position)
);
alter table public.business_account_item_recipe_components enable row level security;
revoke all on public.business_account_item_recipe_components from public,anon,authenticated;

create function public.bump_linked_recipe_revision()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.current and not new.current and exists(select 1 from public.business_product_recipe_links where business_id=old.business_id and recipe_id=old.id) then
    perform 1 from public.test_businesses where id=old.business_id for update;
    perform public.assert_business_devices_synced(old.business_id);
    update public.test_businesses set configuration_revision=configuration_revision+1 where id=old.business_id;
  end if;
  return new;
end;
$$;
create trigger linked_recipe_revision before update of current on public.business_recipes
  for each row execute function public.bump_linked_recipe_revision();

create function public.validate_linked_recipe_version()
returns trigger language plpgsql security definer set search_path = '' as $$
declare ingredient_count integer; valid_count integer; recipe public.business_recipes;
begin
  select * into recipe from public.business_recipes where id=new.id and version=new.version and current;
  if not found or not exists(select 1 from public.business_product_recipe_links where business_id=recipe.business_id and recipe_id=recipe.id) then return null; end if;
  if recipe.yield_quantity is null or recipe.yield_unit<>'unit' then raise exception 'La receta vinculada debe indicar su rendimiento en unidades'; end if;
  select count(*),count(*) filter(where ri.inventory_item_id is not null and i.active and public.convert_business_inventory_quantity(ri.quantity,ri.unit,i.base_unit) is not null)
    into ingredient_count,valid_count from public.business_recipe_ingredients ri left join public.business_inventory_items i on i.id=ri.inventory_item_id
    where ri.recipe_id=recipe.id and ri.recipe_version=recipe.version;
  if ingredient_count=0 or valid_count<>ingredient_count then raise exception 'La receta vinculada necesita ingredientes con equivalencias compatibles en Inventario'; end if;
  return null;
end;
$$;
create constraint trigger validate_linked_recipe_at_commit after insert or update on public.business_recipes
  deferrable initially deferred for each row execute function public.validate_linked_recipe_version();

create function public.list_business_recipes_for_inventory(p_business_id uuid)
returns table(id uuid,version integer,name text,yield_quantity numeric,yield_unit text,ingredients jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para consultar Inventario requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses b where b.id=p_business_id and 'inventario'=any(b.enabled_modules)) then raise exception 'Inventario está desactivado' using errcode='55000'; end if;
  return query select r.id,r.version,r.name,r.yield_quantity,r.yield_unit,
    coalesce((select jsonb_agg(jsonb_build_object('name',ri.ingredient_name,'quantity',ri.quantity::text,'unit',ri.unit,'inventory_item_id',ri.inventory_item_id,'base_unit',i.base_unit) order by ri.position)
      from public.business_recipe_ingredients ri left join public.business_inventory_items i on i.id=ri.inventory_item_id
      where ri.recipe_id=r.id and ri.recipe_version=r.version),'[]'::jsonb)
    from public.business_recipes r where r.business_id=p_business_id and r.current order by r.name;
end;
$$;
revoke all on function public.list_business_recipes_for_inventory(uuid) from public,anon;
grant execute on function public.list_business_recipes_for_inventory(uuid) to authenticated;

create function public.save_business_product_recipe_link(p_business_id uuid,p_product_id uuid,p_recipe_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare product public.business_products; recipe public.business_recipes; ingredient record; changed boolean;
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para operar Inventario requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'inventario'=any(enabled_modules)) then raise exception 'Inventario está desactivado' using errcode='55000'; end if;
  perform 1 from public.test_businesses where id=p_business_id for update;
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para operar Inventario requerido' using errcode='42501'; end if;
  perform public.assert_business_devices_synced(p_business_id);
  select * into product from public.business_products where id=p_product_id and business_id=p_business_id and active;
  if not found or product.sale_mode<>'quantity' then raise exception 'Selecciona un producto activo vendido por cantidad'; end if;
  if p_recipe_id is not null then
    select * into recipe from public.business_recipes where id=p_recipe_id and business_id=p_business_id and current;
    if not found or recipe.yield_quantity is null or recipe.yield_unit<>'unit' then raise exception 'La receta debe declarar cuántas unidades produce'; end if;
    if exists(select 1 from public.business_inventory_items where business_id=p_business_id and product_id=p_product_id and item_kind='product' and active) then raise exception 'Desactiva el control de producto terminado antes de vincular una receta'; end if;
    if not exists(select 1 from public.business_recipe_ingredients where recipe_id=recipe.id and recipe_version=recipe.version) then raise exception 'La receta no tiene ingredientes'; end if;
    for ingredient in select ri.inventory_item_id,ri.quantity,ri.unit,i.base_unit,i.active from public.business_recipe_ingredients ri left join public.business_inventory_items i on i.id=ri.inventory_item_id
      where ri.recipe_id=recipe.id and ri.recipe_version=recipe.version loop
      if ingredient.inventory_item_id is null or not coalesce(ingredient.active,false) or public.convert_business_inventory_quantity(ingredient.quantity,ingredient.unit,ingredient.base_unit) is null then raise exception 'Cada ingrediente debe tener una equivalencia compatible en Inventario'; end if;
    end loop;
  end if;
  select (p_recipe_id is distinct from (select recipe_id from public.business_product_recipe_links where business_id=p_business_id and product_id=p_product_id)) into changed;
  if not changed then return; end if;
  if p_recipe_id is null then delete from public.business_product_recipe_links where business_id=p_business_id and product_id=p_product_id;
  else insert into public.business_product_recipe_links(business_id,product_id,recipe_id,created_by) values(p_business_id,p_product_id,p_recipe_id,auth.uid())
    on conflict(business_id,product_id) do update set recipe_id=excluded.recipe_id,created_by=excluded.created_by,updated_at=now();
  end if;
  update public.test_businesses set configuration_revision=configuration_revision+1 where id=p_business_id;
end;
$$;
revoke all on function public.save_business_product_recipe_link(uuid,uuid,uuid) from public,anon;
grant execute on function public.save_business_product_recipe_link(uuid,uuid,uuid) to authenticated;

create function public.list_business_product_recipe_links(p_business_id uuid)
returns table(product_id uuid,recipe_id uuid,recipe_name text,recipe_version integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para consultar Inventario requerido' using errcode='42501'; end if;
  return query select l.product_id,l.recipe_id,r.name,r.version from public.business_product_recipe_links l
    join public.business_recipes r on r.id=l.recipe_id and r.business_id=l.business_id and r.current
    where l.business_id=p_business_id order by r.name;
end;
$$;
revoke all on function public.list_business_product_recipe_links(uuid) from public,anon;
grant execute on function public.list_business_product_recipe_links(uuid) to authenticated;

create function public.prevent_dual_controlled_product_and_recipe()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.active and new.item_kind='product' and exists(select 1 from public.business_product_recipe_links where business_id=new.business_id and product_id=new.product_id) then
    raise exception 'Este producto ya consume una receta; elimina ese vínculo antes de controlar existencias del producto';
  end if;
  return new;
end;
$$;
create trigger prevent_dual_product_control before insert or update of active,product_id,item_kind on public.business_inventory_items
  for each row execute function public.prevent_dual_controlled_product_and_recipe();

create or replace function public.set_business_inventory_device_allocations(p_business_id uuid,p_item_id uuid,p_allocations jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare item public.business_inventory_items; allocation jsonb; allocation_sum numeric; existing public.business_inventory_device_allocations;
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para operar Inventario requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'inventario'=any(enabled_modules)) then raise exception 'Inventario está desactivado' using errcode='55000'; end if;
  perform 1 from public.test_businesses where id=p_business_id for update;
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para operar Inventario requerido' using errcode='42501'; end if;
  perform public.assert_business_devices_synced(p_business_id);
  select * into item from public.business_inventory_items where id=p_item_id and business_id=p_business_id and active and item_kind in ('product','ingredient') for update;
  if not found then raise exception 'Artículo controlado no encontrado'; end if;
  if p_allocations is null or jsonb_typeof(p_allocations)<>'array' or exists(select 1 from jsonb_array_elements(p_allocations) a where jsonb_typeof(a)<>'object' or a->>'device_id' is null or coalesce(a->>'quantity','') !~ '^(0|[1-9][0-9]*)([.][0-9]{1,6})?$') then raise exception 'Distribución de cupos inválida'; end if;
  if item.base_unit='unit' and exists(select 1 from jsonb_array_elements(p_allocations) a where (a->>'quantity')::numeric<>trunc((a->>'quantity')::numeric)) then raise exception 'Los cupos de productos deben ser unidades enteras'; end if;
  if exists(select 1 from (select a->>'device_id' device_id,count(*) n from jsonb_array_elements(p_allocations) a group by 1) d where d.n>1) then raise exception 'Un celular aparece más de una vez'; end if;
  for allocation in select value from jsonb_array_elements(p_allocations) loop
    if not exists(select 1 from public.business_devices d where d.business_id=p_business_id and d.device_id=allocation->>'device_id' and d.status='authorized' and d.expires_at>now()) then raise exception 'Solo se asignan cupos a celulares autorizados y vigentes'; end if;
    select * into existing from public.business_inventory_device_allocations where item_id=p_item_id and device_id=allocation->>'device_id' for update;
    if found and (allocation->>'quantity')::numeric < existing.used_quantity+existing.reserved_quantity then raise exception 'El cupo no puede ser menor a cantidades usadas o reservadas'; end if;
    insert into public.business_inventory_device_allocations(business_id,item_id,device_id,assigned_quantity) values(p_business_id,p_item_id,allocation->>'device_id',(allocation->>'quantity')::numeric)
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

create or replace function public.allocate_business_inventory_equally(p_business_id uuid,p_item_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare item public.business_inventory_items; total_devices integer; per_device numeric;
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para operar Inventario requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'inventario'=any(enabled_modules)) then raise exception 'Inventario está desactivado' using errcode='55000'; end if;
  perform 1 from public.test_businesses where id=p_business_id for update;
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para operar Inventario requerido' using errcode='42501'; end if;
  perform public.assert_business_devices_synced(p_business_id);
  select * into item from public.business_inventory_items where id=p_item_id and business_id=p_business_id and active and item_kind in ('product','ingredient') for update;
  if not found then raise exception 'Artículo controlado no encontrado'; end if;
  select count(*) into total_devices from public.business_devices where business_id=p_business_id and status='authorized' and expires_at>now();
  if total_devices=0 then raise exception 'No hay celulares autorizados'; end if;
  per_device:=floor(item.quantity_on_hand/total_devices*(case when item.base_unit='unit' then 1 else 1000000 end))/(case when item.base_unit='unit' then 1 else 1000000 end);
  update public.business_inventory_device_allocations set assigned_quantity=used_quantity+reserved_quantity where item_id=p_item_id;
  insert into public.business_inventory_device_allocations(business_id,item_id,device_id,assigned_quantity)
    select p_business_id,p_item_id,d.device_id,per_device from public.business_devices d where d.business_id=p_business_id and d.status='authorized' and d.expires_at>now()
    on conflict(item_id,device_id) do update set assigned_quantity=greatest(business_inventory_device_allocations.used_quantity+business_inventory_device_allocations.reserved_quantity,excluded.assigned_quantity),updated_at=now();
end;
$$;
revoke all on function public.allocate_business_inventory_equally(uuid,uuid) from public,anon;
grant execute on function public.allocate_business_inventory_equally(uuid,uuid) to authenticated;

create or replace function public.list_business_inventory_device_allocations(p_business_id uuid)
returns table(item_id uuid,item_name text,product_id uuid,device_id text,device_name text,assigned_quantity numeric,used_quantity numeric,reserved_quantity numeric,available_quantity numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para consultar Inventario requerido' using errcode='42501'; end if;
  return query select i.id,i.name,i.product_id,d.device_id,d.name,coalesce(a.assigned_quantity,0),coalesce(a.used_quantity,0),coalesce(a.reserved_quantity,0),coalesce(a.assigned_quantity-a.used_quantity-a.reserved_quantity,0)
    from public.business_inventory_items i join public.business_devices d on d.business_id=i.business_id and d.status='authorized' and d.expires_at>now()
    left join public.business_inventory_device_allocations a on a.item_id=i.id and a.device_id=d.device_id
    where i.business_id=p_business_id and i.active and i.item_kind in ('product','ingredient') order by i.name,d.name;
end;
$$;
revoke all on function public.list_business_inventory_device_allocations(uuid) from public,anon;
grant execute on function public.list_business_inventory_device_allocations(uuid) to authenticated;

drop function public.list_business_inventory_sales_capacity(uuid,text,uuid);
create function public.list_business_inventory_sales_capacity(p_business_id uuid,p_device_id text,p_actor_id uuid)
returns table(product_id uuid,available_quantity numeric,reserved_quantity numeric,quantity_on_hand numeric,recipe_id uuid,recipe_version integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'orders.write') then raise exception 'Permiso para consultar cupos de venta requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'inventario'=any(enabled_modules)) then return; end if;
  return query
  with recipe_caps as (
    select l.product_id,l.recipe_id,r.version,bool_and(calc.per_product_base is not null and calc.per_product_base>0) as valid,
      floor(min(case when calc.per_product_base>0 then greatest(coalesce(a.assigned_quantity-a.used_quantity-a.reserved_quantity,0),0)/calc.per_product_base else 0 end)) as device_available,
      floor(min(case when calc.per_product_base>0 then greatest(i.quantity_on_hand-coalesce((select sum(allocation.reserved_quantity) from public.business_inventory_device_allocations allocation where allocation.item_id=i.id),0),0)/calc.per_product_base else 0 end)) as stock_available,
      coalesce((select sum(u.reserved_units) from public.business_account_item_recipe_usage u where u.business_id=l.business_id and u.product_id=l.product_id and u.device_id=p_device_id),0)::numeric as device_reserved
    from public.business_product_recipe_links l
    join public.business_recipes r on r.id=l.recipe_id and r.business_id=l.business_id and r.current
    join public.business_recipe_ingredients ri on ri.recipe_id=r.id and ri.recipe_version=r.version
    join public.business_inventory_items i on i.id=ri.inventory_item_id and i.business_id=l.business_id and i.item_kind='ingredient' and i.active
    left join public.business_inventory_device_allocations a on a.item_id=i.id and a.device_id=p_device_id
    cross join lateral (select public.convert_business_inventory_quantity(ri.quantity,ri.unit,i.base_unit)/r.yield_quantity as per_product_base) calc
    where l.business_id=p_business_id group by l.business_id,l.product_id,l.recipe_id,r.version
  )
  select i.product_id,coalesce(a.assigned_quantity-a.used_quantity-a.reserved_quantity,0),coalesce(a.reserved_quantity,0),i.quantity_on_hand,null::uuid,null::integer
    from public.business_inventory_items i left join public.business_inventory_device_allocations a on a.item_id=i.id and a.device_id=p_device_id
    where i.business_id=p_business_id and i.item_kind='product' and i.active
  union all
  select c.product_id,case when c.valid then coalesce(c.device_available,0) else 0 end,c.device_reserved,
    case when c.valid then coalesce(c.stock_available,0) else 0 end,c.recipe_id,c.version from recipe_caps c;
end;
$$;
revoke all on function public.list_business_inventory_sales_capacity(uuid,text,uuid) from public,anon;
grant execute on function public.list_business_inventory_sales_capacity(uuid,text,uuid) to authenticated;

create function public.reserve_business_recipe_for_item(p_item_id uuid,p_business_id uuid,p_product_id uuid,p_device_id text,p_recipe_id uuid,p_recipe_version integer,p_quantity integer,p_consume boolean,p_recipe_snapshot_known boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare recipe_id_value uuid; recipe_version_value integer; current_recipe_id uuid; recipe public.business_recipes; ingredient record; total_base numeric; per_product numeric; target_quantity numeric; reserve_amount numeric; allocation public.business_inventory_device_allocations; item public.business_inventory_items; component_count integer; recipe_ingredient_count integer;
begin
  if p_recipe_snapshot_known then
    if p_recipe_id is null then
      if p_recipe_version is not null then raise exception 'La versión de receta no coincide con su captura'; end if;
      return;
    end if;
    if p_recipe_version is null then raise exception 'La captura de receta no incluye su versión'; end if;
    recipe_id_value:=p_recipe_id;recipe_version_value:=p_recipe_version;
  else
    select recipe_id into current_recipe_id from public.business_product_recipe_links where business_id=p_business_id and product_id=p_product_id;
    if not found then
      if p_recipe_id is not null then raise exception 'El producto ya no tiene esta receta vinculada; revisa la operación'; end if;
      return;
    end if;
    if p_recipe_id is not null and p_recipe_id<>current_recipe_id then raise exception 'La receta de esta operación cambió; revisa la operación'; end if;
    recipe_id_value:=coalesce(p_recipe_id,current_recipe_id);
    select version into recipe_version_value from public.business_recipes where id=recipe_id_value and business_id=p_business_id and current;
    recipe_version_value:=coalesce(p_recipe_version,recipe_version_value);
  end if;
  select * into recipe from public.business_recipes where id=recipe_id_value and version=recipe_version_value and business_id=p_business_id;
  if not found or recipe.yield_quantity is null or recipe.yield_unit<>'unit' then raise exception 'La versión de receta no tiene una cantidad resultante utilizable'; end if;
  insert into public.business_account_item_recipe_usage(item_id,business_id,product_id,recipe_id,recipe_version,device_id,output_quantity,reserved_units,consumed_units,yield_quantity)
    values(p_item_id,p_business_id,p_product_id,recipe_id_value,recipe_version_value,p_device_id,p_quantity,p_quantity,0,recipe.yield_quantity);
  for ingredient in
    select ri.position,ri.ingredient_name,ri.quantity,ri.unit,ri.inventory_item_id,i.base_unit,
      public.convert_business_inventory_quantity(ri.quantity,ri.unit,i.base_unit) as quantity_base
    from public.business_recipe_ingredients ri join public.business_inventory_items i on i.id=ri.inventory_item_id and i.business_id=p_business_id and i.item_kind='ingredient' and i.active
    where ri.recipe_id=recipe_id_value and ri.recipe_version=recipe_version_value order by ri.position
  loop
    if ingredient.quantity_base is null or ingredient.quantity_base<=0 then raise exception 'La receta tiene un ingrediente sin equivalencia compatible'; end if;
    total_base:=ingredient.quantity_base;
    per_product:=total_base/recipe.yield_quantity;
    insert into public.business_recipe_consumption_counters(business_id,recipe_id,recipe_version,position,inventory_item_id,yield_quantity,recipe_total_base_quantity)
      values(p_business_id,recipe_id_value,recipe_version_value,ingredient.position,ingredient.inventory_item_id,recipe.yield_quantity,total_base)
      on conflict(business_id,recipe_id,recipe_version,position) do nothing;
    perform 1 from public.business_recipe_consumption_counters where business_id=p_business_id and recipe_id=recipe_id_value and recipe_version=recipe_version_value and position=ingredient.position for update;
    select * into item from public.business_inventory_items where id=ingredient.inventory_item_id for update;
    select * into allocation from public.business_inventory_device_allocations where item_id=ingredient.inventory_item_id and device_id=p_device_id for update;
    if not found then raise exception 'Este celular no tiene cupo asignado para %',ingredient.ingredient_name; end if;
    select round(total_base*(c.consumed_units+c.reserved_units+p_quantity)/recipe.yield_quantity,6)-c.consumed_quantity-c.reserved_quantity
      into reserve_amount from public.business_recipe_consumption_counters c where c.business_id=p_business_id and c.recipe_id=recipe_id_value and c.recipe_version=recipe_version_value and c.position=ingredient.position;
    if reserve_amount<0 or allocation.assigned_quantity-allocation.used_quantity-allocation.reserved_quantity<reserve_amount
      or item.quantity_on_hand-(select coalesce(sum(a.reserved_quantity),0) from public.business_inventory_device_allocations a where a.item_id=item.id)<reserve_amount then raise exception 'Cupo o existencias insuficientes de %',ingredient.ingredient_name; end if;
    update public.business_inventory_device_allocations set reserved_quantity=reserved_quantity+reserve_amount,updated_at=now() where item_id=item.id and device_id=p_device_id;
    update public.business_recipe_consumption_counters set reserved_units=reserved_units+p_quantity,reserved_quantity=reserved_quantity+reserve_amount
      where business_id=p_business_id and recipe_id=recipe_id_value and recipe_version=recipe_version_value and position=ingredient.position;
    insert into public.business_account_item_recipe_components(item_id,business_id,recipe_id,recipe_version,position,inventory_item_id,device_id,ingredient_name,inventory_base_unit,recipe_total_base_quantity,yield_quantity,per_product_base_quantity,reserved_quantity)
      values(p_item_id,p_business_id,recipe_id_value,recipe_version_value,ingredient.position,item.id,p_device_id,ingredient.ingredient_name,item.base_unit,total_base,recipe.yield_quantity,per_product,reserve_amount);
  end loop;
  select count(*) into component_count from public.business_account_item_recipe_components where item_id=p_item_id;
  select count(*) into recipe_ingredient_count from public.business_recipe_ingredients where recipe_id=recipe_id_value and recipe_version=recipe_version_value;
  if component_count=0 or component_count<>recipe_ingredient_count then raise exception 'La versión de receta tiene ingredientes no vinculados'; end if;
  if p_consume then perform public.consume_business_recipe_units(p_item_id,p_quantity); end if;
end;
$$;

create function public.consume_business_recipe_units(p_item_id uuid,p_quantity integer)
returns void language plpgsql security definer set search_path = '' as $$
declare usage public.business_account_item_recipe_usage; component public.business_account_item_recipe_components; counter public.business_recipe_consumption_counters; allocation public.business_inventory_device_allocations; item public.business_inventory_items; consume_amount numeric; release_amount numeric;
begin
  select * into usage from public.business_account_item_recipe_usage where item_id=p_item_id for update;
  if not found then return; end if;
  if p_quantity<1 or usage.reserved_units<p_quantity then raise exception 'La receta no tiene esa cantidad reservada'; end if;
  for component in select * from public.business_account_item_recipe_components where item_id=p_item_id order by position for update loop
    select * into counter from public.business_recipe_consumption_counters where business_id=component.business_id and recipe_id=component.recipe_id and recipe_version=component.recipe_version and position=component.position for update;
    consume_amount:=round(component.recipe_total_base_quantity*(counter.consumed_units+p_quantity)/component.yield_quantity,6)-counter.consumed_quantity;
    release_amount:=round(component.recipe_total_base_quantity*(usage.consumed_units+p_quantity)/component.yield_quantity,6)-round(component.recipe_total_base_quantity*usage.consumed_units/component.yield_quantity,6);
    if release_amount<consume_amount then release_amount:=consume_amount; end if;
    if release_amount>component.reserved_quantity or consume_amount<0 then raise exception 'La reserva de ingrediente no coincide con las cantidades preparadas'; end if;
    select * into allocation from public.business_inventory_device_allocations where item_id=component.inventory_item_id and device_id=component.device_id for update;
    select * into item from public.business_inventory_items where id=component.inventory_item_id for update;
    if allocation.reserved_quantity<release_amount or item.quantity_on_hand<consume_amount then raise exception 'El cupo o saldo del ingrediente ya no alcanza'; end if;
    update public.business_inventory_device_allocations set reserved_quantity=reserved_quantity-release_amount,used_quantity=used_quantity+consume_amount,updated_at=now() where item_id=component.inventory_item_id and device_id=component.device_id;
    update public.business_inventory_items set quantity_on_hand=quantity_on_hand-consume_amount where id=component.inventory_item_id;
    update public.business_recipe_consumption_counters set reserved_units=reserved_units-p_quantity,reserved_quantity=reserved_quantity-release_amount,
      consumed_units=consumed_units+p_quantity,consumed_quantity=consumed_quantity+consume_amount
      where business_id=component.business_id and recipe_id=component.recipe_id and recipe_version=component.recipe_version and position=component.position;
    update public.business_account_item_recipe_components set reserved_quantity=reserved_quantity-release_amount,consumed_quantity=consumed_quantity+consume_amount where item_id=component.item_id and position=component.position;
  end loop;
  update public.business_account_item_recipe_usage set reserved_units=reserved_units-p_quantity,consumed_units=consumed_units+p_quantity where item_id=p_item_id;
end;
$$;

drop function public.add_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer,text,boolean);
create function public.add_business_account_item(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_account_id uuid,p_product_id uuid,p_quantity integer,p_amount text,p_delivered boolean default true,p_recipe_id uuid default null,p_recipe_version integer default null,p_recipe_snapshot_known boolean default false)
returns public.business_account_items language plpgsql security definer set search_path = '' as $$
declare product public.business_products; account public.business_accounts; existing public.business_account_items; total numeric; units integer; controlled_item public.business_inventory_items; allocation public.business_inventory_device_allocations; created public.business_account_items; recipe_link public.business_product_recipe_links; inventory_enabled boolean;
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
  select 'inventario'=any(enabled_modules) into inventory_enabled from public.test_businesses where id=p_business_id;
  select * into controlled_item from public.business_inventory_items where business_id=p_business_id and product_id=p_product_id and item_kind='product' and active and inventory_enabled for update;
  if found then
    if product.sale_mode<>'quantity' or controlled_item.base_unit<>'unit' then raise exception 'Solo se controlan existencias unitarias de productos vendidos por cantidad'; end if;
    select * into allocation from public.business_inventory_device_allocations where item_id=controlled_item.id and device_id=p_device_id for update;
    if not found or allocation.assigned_quantity-allocation.used_quantity-allocation.reserved_quantity<units then raise exception 'Este celular agotó su cupo para este producto'; end if;
    if p_delivered then
      if controlled_item.quantity_on_hand<units then raise exception 'No quedan existencias disponibles para entregar'; end if;
      update public.business_inventory_device_allocations set used_quantity=used_quantity+units,updated_at=now() where item_id=controlled_item.id and device_id=p_device_id;
      update public.business_inventory_items set quantity_on_hand=quantity_on_hand-units where id=controlled_item.id;
    else update public.business_inventory_device_allocations set reserved_quantity=reserved_quantity+units,updated_at=now() where item_id=controlled_item.id and device_id=p_device_id;
    end if;
  end if;
  if inventory_enabled and not p_recipe_snapshot_known then select * into recipe_link from public.business_product_recipe_links where business_id=p_business_id and product_id=p_product_id; end if;
  if recipe_link.product_id is not null and controlled_item.id is not null then raise exception 'Un producto usa control de producto terminado o consumo de receta, no ambos'; end if;
  if p_recipe_id is not null and recipe_link.product_id is null and not p_recipe_snapshot_known then raise exception 'La receta de esta operación ya no está vinculada; revisa la operación'; end if;
  if recipe_link.product_id is not null and product.sale_mode<>'quantity' then raise exception 'Una receta solo puede vincularse a productos vendidos por cantidad'; end if;
  insert into public.business_account_items(business_id,account_id,operation_id,product_id,product_name,sale_mode,quantity,unit_price_minor_units,line_total_minor_units,service_status,delivered_quantity,created_by,created_device_id)
    values(p_business_id,p_account_id,p_operation_id,product.id,product.name,product.sale_mode,p_quantity,product.price_minor_units,total::text,case when p_delivered then 'delivered' else 'pending' end,case when p_delivered then units else 0 end,p_actor_id,p_device_id) returning * into created;
  if controlled_item.id is not null then
    insert into public.business_account_item_inventory(item_id,business_id,inventory_item_id,device_id,reserved_quantity,consumed_quantity)
      values(created.id,p_business_id,controlled_item.id,p_device_id,case when p_delivered then 0 else units end,case when p_delivered then units else 0 end);
  elsif p_recipe_id is not null or (recipe_link.product_id is not null and not p_recipe_snapshot_known) then
    if not inventory_enabled then raise exception 'Inventario se desactivó antes de sincronizar esta venta con receta'; end if;
    perform public.reserve_business_recipe_for_item(created.id,p_business_id,p_product_id,p_device_id,p_recipe_id,p_recipe_version,units,p_delivered,p_recipe_snapshot_known);
  end if;
  return created;
end;
$$;
revoke all on function public.add_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer,text,boolean,uuid,integer,boolean) from public,anon;
grant execute on function public.add_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer,text,boolean,uuid,integer,boolean) to authenticated;

create or replace function public.record_business_item_service_movement(
  p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_item_id uuid,p_movement text,p_quantity integer,p_recorded_at timestamptz
) returns public.business_account_items language plpgsql security definer set search_path = '' as $$
declare existing public.business_account_item_service_movements; item public.business_account_items; account public.business_accounts; units integer; movement_quantity integer; inventory_link public.business_account_item_inventory; inventory_item public.business_inventory_items; recipe_usage public.business_account_item_recipe_usage; recipe_quantity integer;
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
    perform public.consume_business_recipe_units(p_item_id,movement_quantity);
    update public.business_account_items set ready_quantity=ready_quantity+movement_quantity where id=p_item_id returning * into item;
  else
    if account.payment_timing_at_open='before_service' and account.status<>'paid' then raise exception 'Cobra la cuenta antes de entregar los productos'; end if;
    select * into recipe_usage from public.business_account_item_recipe_usage where item_id=p_item_id;
    if found then
      recipe_quantity:=greatest(0,movement_quantity-least(item.ready_quantity,movement_quantity));
      if recipe_quantity>0 then perform public.consume_business_recipe_units(p_item_id,recipe_quantity); end if;
    end if;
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
declare existing public.business_account_item_transfers; source_item public.business_account_items; source_account public.business_accounts; destination_account public.business_accounts; moved_amount numeric; destination_item public.business_account_items; original_source_account_id uuid; moved_ready integer; moved_delivered integer; moved_quantity integer; inventory_link public.business_account_item_inventory; moved_consumed integer; moved_reserved integer; recipe_usage public.business_account_item_recipe_usage; recipe_component public.business_account_item_recipe_components; recipe_consumed integer; recipe_reserved integer; moved_component_consumed numeric; moved_component_reserved numeric;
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
    select * into recipe_usage from public.business_account_item_recipe_usage where item_id=source_item.id for update;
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
    if recipe_usage.item_id is not null then
      recipe_consumed:=least(recipe_usage.consumed_units,moved_ready+moved_delivered);
      recipe_reserved:=moved_quantity-recipe_consumed;
      if recipe_usage.consumed_units<recipe_consumed or recipe_usage.reserved_units<recipe_reserved then raise exception 'La reserva de receta de la línea no coincide con su estado'; end if;
      update public.business_account_item_recipe_usage set output_quantity=output_quantity-moved_quantity,reserved_units=reserved_units-recipe_reserved,consumed_units=consumed_units-recipe_consumed where item_id=source_item.id;
      insert into public.business_account_item_recipe_usage(item_id,business_id,product_id,recipe_id,recipe_version,device_id,output_quantity,reserved_units,consumed_units,yield_quantity)
        values(destination_item.id,recipe_usage.business_id,recipe_usage.product_id,recipe_usage.recipe_id,recipe_usage.recipe_version,recipe_usage.device_id,moved_quantity,recipe_reserved,recipe_consumed,recipe_usage.yield_quantity);
      for recipe_component in select * from public.business_account_item_recipe_components where item_id=source_item.id order by position for update loop
        moved_component_consumed:=case when recipe_usage.consumed_units=0 then 0 else round(recipe_component.consumed_quantity*recipe_consumed/recipe_usage.consumed_units,6) end;
        moved_component_reserved:=case when recipe_usage.reserved_units=0 then 0 else round(recipe_component.reserved_quantity*recipe_reserved/recipe_usage.reserved_units,6) end;
        update public.business_account_item_recipe_components set consumed_quantity=consumed_quantity-moved_component_consumed,reserved_quantity=reserved_quantity-moved_component_reserved where item_id=source_item.id and position=recipe_component.position;
        insert into public.business_account_item_recipe_components(item_id,business_id,recipe_id,recipe_version,position,inventory_item_id,device_id,ingredient_name,inventory_base_unit,recipe_total_base_quantity,yield_quantity,per_product_base_quantity,reserved_quantity,consumed_quantity)
          values(destination_item.id,recipe_component.business_id,recipe_component.recipe_id,recipe_component.recipe_version,recipe_component.position,recipe_component.inventory_item_id,recipe_component.device_id,recipe_component.ingredient_name,recipe_component.inventory_base_unit,recipe_component.recipe_total_base_quantity,recipe_component.yield_quantity,recipe_component.per_product_base_quantity,moved_component_reserved,moved_component_consumed);
      end loop;
    end if;
  end if;
  insert into public.business_account_item_transfers(operation_id,business_id,source_account_id,destination_account_id,source_item_id,destination_item_id,quantity,amount_minor_units,created_by)
    values(p_operation_id,p_business_id,source_account.id,destination_account.id,source_item.id,destination_item.id,p_quantity,moved_amount::text,p_actor_id) returning * into existing;
  return existing;
end;
$$;
revoke all on function public.move_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer) from public,anon;
grant execute on function public.move_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer) to authenticated;
