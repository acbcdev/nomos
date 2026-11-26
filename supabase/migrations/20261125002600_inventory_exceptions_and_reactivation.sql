alter table public.test_businesses add column inventory_disabled_at timestamptz default now();

create function public.track_inventory_module_window()
returns trigger language plpgsql set search_path = '' as $$
begin
  if 'inventario'=any(new.enabled_modules) then new.inventory_disabled_at:=null;
  elsif tg_op='INSERT' or 'inventario'=any(old.enabled_modules) then new.inventory_disabled_at:=now();
  end if;
  return new;
end;
$$;
create trigger track_inventory_module_window before insert or update of enabled_modules on public.test_businesses
  for each row execute function public.track_inventory_module_window();

create table public.business_inventory_reactivation_counts(
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  item_id uuid not null references public.business_inventory_items(id) on delete cascade,
  disabled_at timestamptz not null,
  quantity numeric(24,6) not null check(quantity>=0),
  recorded_by uuid not null references auth.users(id),
  recorded_at timestamptz not null default now(),
  applied_at timestamptz,
  primary key(business_id,item_id,disabled_at)
);
alter table public.business_inventory_reactivation_counts enable row level security;
revoke all on public.business_inventory_reactivation_counts from public,anon,authenticated;

create function public.record_business_inventory_reactivation_count(p_business_id uuid,p_item_id uuid,p_quantity numeric)
returns void language plpgsql security definer set search_path = '' as $$
declare disabled_at_value timestamptz; item public.business_inventory_items;
begin
  if not public.member_has_permission(p_business_id,'inventory.write') or not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permisos de configuración e Inventario requeridos' using errcode='42501'; end if;
  select b.inventory_disabled_at into disabled_at_value from public.test_businesses b where b.id=p_business_id and not ('inventario'=any(b.enabled_modules)) for update;
  if not found or disabled_at_value is null then raise exception 'Inventario no está pendiente de reactivación'; end if;
  if p_quantity is null or p_quantity<0 then raise exception 'El conteo físico no puede ser negativo'; end if;
  select * into item from public.business_inventory_items i where i.business_id=p_business_id and i.id=p_item_id and i.active for update;
  if not found then raise exception 'Artículo activo no encontrado'; end if;
  insert into public.business_inventory_reactivation_counts(business_id,item_id,disabled_at,quantity,recorded_by,recorded_at,applied_at)
    values(p_business_id,p_item_id,disabled_at_value,p_quantity,auth.uid(),now(),null)
    on conflict(business_id,item_id,disabled_at) do update set quantity=excluded.quantity,recorded_by=excluded.recorded_by,recorded_at=excluded.recorded_at,applied_at=null;
end;
$$;
revoke all on function public.record_business_inventory_reactivation_count(uuid,uuid,numeric) from public,anon;
grant execute on function public.record_business_inventory_reactivation_count(uuid,uuid,numeric) to authenticated;

create function public.apply_inventory_reactivation_counts()
returns trigger language plpgsql security definer set search_path = '' as $$
declare count_row public.business_inventory_reactivation_counts; item public.business_inventory_items; disabled_at_value timestamptz;
begin
  if not ('inventario'=any(old.enabled_modules)) and 'inventario'=any(new.enabled_modules) and old.inventory_disabled_at is not null then
    disabled_at_value:=old.inventory_disabled_at;
    if exists(select 1 from public.business_inventory_items i where i.business_id=new.id and i.active and not exists(select 1 from public.business_inventory_reactivation_counts c where c.business_id=new.id and c.item_id=i.id and c.disabled_at=disabled_at_value)) then
      raise exception 'Cuenta el inventario físico de cada artículo activo antes de reactivarlo';
    end if;
    for count_row in select * from public.business_inventory_reactivation_counts c where c.business_id=new.id and c.disabled_at=disabled_at_value and c.applied_at is null order by c.item_id for update loop
      select * into item from public.business_inventory_items i where i.business_id=new.id and i.id=count_row.item_id for update;
      update public.business_inventory_items set quantity_on_hand=count_row.quantity where id=item.id;
      update public.business_inventory_device_allocations set assigned_quantity=used_quantity+reserved_quantity where item_id=item.id;
      update public.business_inventory_reactivation_counts set applied_at=now() where business_id=new.id and item_id=item.id and disabled_at=disabled_at_value;
    end loop;
  end if;
  return new;
end;
$$;
create trigger apply_inventory_reactivation_counts after update of enabled_modules on public.test_businesses
  for each row execute function public.apply_inventory_reactivation_counts();

create function public.guard_inventory_module_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if 'inventario'=any(old.enabled_modules) and not 'inventario'=any(new.enabled_modules) and exists(
    select 1 from public.business_account_items i join public.business_accounts a on a.id=i.account_id
    where i.business_id=old.id and a.status='open' and i.service_status<>'delivered'
  ) then raise exception 'Cierra o completa las cuentas abiertas antes de desactivar Inventario'; end if;
  return new;
end;
$$;
create trigger guard_inventory_module_change before update of enabled_modules on public.test_businesses
  for each row execute function public.guard_inventory_module_change();

create table public.business_inventory_adjustments(
  operation_id uuid primary key,
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  item_id uuid not null references public.business_inventory_items(id),
  device_id text not null,
  kind text not null check(kind in ('loss','return','surplus')),
  quantity numeric(24,6) not null check(quantity>0),
  reason text not null check(char_length(trim(reason)) between 3 and 500),
  returned_item_id uuid references public.business_account_items(id),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.business_inventory_adjustments enable row level security;
revoke all on public.business_inventory_adjustments from public,anon,authenticated;

create function public.list_business_inventory_adjustments(p_business_id uuid)
returns table(operation_id uuid,item_id uuid,item_name text,device_id text,kind text,quantity numeric,reason text,returned_item_id uuid,created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para consultar Inventario requerido' using errcode='42501'; end if;
  return query select a.operation_id,a.item_id,i.name,a.device_id,a.kind,a.quantity,a.reason,a.returned_item_id,a.created_at from public.business_inventory_adjustments a join public.business_inventory_items i on i.id=a.item_id where a.business_id=p_business_id order by a.created_at desc;
end;
$$;
revoke all on function public.list_business_inventory_adjustments(uuid) from public,anon;
grant execute on function public.list_business_inventory_adjustments(uuid) to authenticated;

create function public.list_business_inventory_returnable_items(p_business_id uuid)
returns table(item_id uuid,item_name text,product_id uuid,delivered_quantity integer,returned_quantity numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para consultar Inventario requerido' using errcode='42501'; end if;
  return query select ai.id,ai.product_name,ai.product_id,ai.delivered_quantity,coalesce(sum(ad.quantity),0)
    from public.business_account_items ai join public.business_inventory_items inv on inv.business_id=ai.business_id and inv.product_id=ai.product_id and inv.item_kind='product' and inv.active
    left join public.business_inventory_adjustments ad on ad.returned_item_id=ai.id and ad.kind='return'
    where ai.business_id=p_business_id and ai.sale_mode='quantity' and ai.delivered_quantity>0
      and not exists(select 1 from public.business_account_item_cancellations c where c.item_id=ai.id)
    group by ai.id having ai.delivered_quantity>coalesce(sum(ad.quantity),0) order by ai.product_name;
end;
$$;
revoke all on function public.list_business_inventory_returnable_items(uuid) from public,anon;
grant execute on function public.list_business_inventory_returnable_items(uuid) to authenticated;

create function public.record_business_inventory_adjustment(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_item_id uuid,p_kind text,p_quantity numeric,p_reason text,p_returned_item_id uuid default null)
returns public.business_inventory_adjustments language plpgsql security definer set search_path = '' as $$
declare item public.business_inventory_items; allocation public.business_inventory_device_allocations; source public.business_account_items; existing public.business_inventory_adjustments; returned numeric;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'inventory.adjust') then raise exception 'Permiso específico para ajustes de Inventario requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses b where b.id=p_business_id and 'inventario'=any(b.enabled_modules)) then raise exception 'Inventario está desactivado' using errcode='55000'; end if;
  if p_kind not in ('loss','return','surplus') or p_quantity is null or p_quantity<=0 or char_length(trim(coalesce(p_reason,''))) not between 3 and 500 then raise exception 'Ajuste de Inventario inválido'; end if;
  select * into existing from public.business_inventory_adjustments where operation_id=p_operation_id for update;
  if found then if existing.business_id=p_business_id and existing.item_id=p_item_id and existing.device_id=p_device_id and existing.kind=p_kind and existing.quantity=p_quantity and existing.reason=trim(p_reason) and existing.returned_item_id is not distinct from p_returned_item_id then return existing; end if; raise exception 'Identificador de ajuste ya usado' using errcode='23505'; end if;
  select * into item from public.business_inventory_items where id=p_item_id and business_id=p_business_id and active for update;
  if not found then raise exception 'Artículo activo no encontrado'; end if;
  if item.base_unit='unit' and p_quantity<>trunc(p_quantity) then raise exception 'La cantidad de un producto terminado debe ser un número entero'; end if;
  select * into allocation from public.business_inventory_device_allocations where item_id=p_item_id and business_id=p_business_id and device_id=p_device_id for update;
  if not found then raise exception 'Este celular no tiene cupo para el artículo'; end if;
  if p_kind='loss' then
    if p_returned_item_id is not null or p_quantity>allocation.assigned_quantity-allocation.used_quantity-allocation.reserved_quantity then raise exception 'La merma supera el cupo disponible de este celular'; end if;
    update public.business_inventory_items set quantity_on_hand=quantity_on_hand-p_quantity where id=p_item_id;
    update public.business_inventory_device_allocations set assigned_quantity=assigned_quantity-p_quantity where item_id=p_item_id and device_id=p_device_id;
  elsif p_kind='return' then
    if item.item_kind<>'product' or p_returned_item_id is null then raise exception 'Solo se repone un producto terminado devuelto físicamente'; end if;
    select * into source from public.business_account_items where id=p_returned_item_id and business_id=p_business_id and product_id=item.product_id for update;
    if not found or source.delivered_quantity<p_quantity then raise exception 'La devolución supera la cantidad entregada del producto'; end if;
    select coalesce(sum(a.quantity),0) into returned from public.business_inventory_adjustments a where a.kind='return' and a.returned_item_id=p_returned_item_id;
    if p_quantity>source.delivered_quantity-returned then raise exception 'Ya se repuso toda la cantidad devuelta disponible'; end if;
    update public.business_inventory_items set quantity_on_hand=quantity_on_hand+p_quantity where id=p_item_id;
    update public.business_inventory_device_allocations set assigned_quantity=assigned_quantity+p_quantity where item_id=p_item_id and device_id=p_device_id;
  else
    if p_returned_item_id is not null then raise exception 'El sobrante físico no se vincula a una venta'; end if;
    update public.business_inventory_items set quantity_on_hand=quantity_on_hand+p_quantity where id=p_item_id;
    update public.business_inventory_device_allocations set assigned_quantity=assigned_quantity+p_quantity where item_id=p_item_id and device_id=p_device_id;
  end if;
  insert into public.business_inventory_adjustments(operation_id,business_id,item_id,device_id,kind,quantity,reason,returned_item_id,created_by)
    values(p_operation_id,p_business_id,p_item_id,p_device_id,p_kind,p_quantity,trim(p_reason),p_returned_item_id,p_actor_id) returning * into existing;
  return existing;
end;
$$;
revoke all on function public.record_business_inventory_adjustment(uuid,uuid,text,uuid,uuid,text,numeric,text,uuid) from public,anon;
grant execute on function public.record_business_inventory_adjustment(uuid,uuid,text,uuid,uuid,text,numeric,text,uuid) to authenticated;

create function public.release_cancelled_business_item_inventory()
returns trigger language plpgsql security definer set search_path = '' as $$
declare link public.business_account_item_inventory; usage public.business_account_item_recipe_usage; component public.business_account_item_recipe_components; counter public.business_recipe_consumption_counters;
begin
  select * into link from public.business_account_item_inventory where item_id=new.item_id for update;
  if link.item_id is not null and link.reserved_quantity>0 then
    update public.business_inventory_device_allocations set reserved_quantity=reserved_quantity-link.reserved_quantity where item_id=link.inventory_item_id and device_id=link.device_id;
    update public.business_account_item_inventory set reserved_quantity=0 where item_id=link.item_id;
  end if;
  select * into usage from public.business_account_item_recipe_usage where item_id=new.item_id for update;
  if usage.item_id is not null and usage.reserved_units>0 then
    for component in select * from public.business_account_item_recipe_components where item_id=new.item_id and reserved_quantity>0 order by position for update loop
      select * into counter from public.business_recipe_consumption_counters where business_id=component.business_id and recipe_id=component.recipe_id and recipe_version=component.recipe_version and position=component.position for update;
      update public.business_recipe_consumption_counters set reserved_units=reserved_units-usage.reserved_units,reserved_quantity=reserved_quantity-component.reserved_quantity where business_id=component.business_id and recipe_id=component.recipe_id and recipe_version=component.recipe_version and position=component.position;
      update public.business_inventory_device_allocations set reserved_quantity=reserved_quantity-component.reserved_quantity where item_id=component.inventory_item_id and device_id=component.device_id;
      update public.business_account_item_recipe_components set reserved_quantity=0 where item_id=component.item_id and position=component.position;
    end loop;
    update public.business_account_item_recipe_usage set reserved_units=0 where item_id=new.item_id;
  end if;
  return new;
end;
$$;
create trigger release_cancelled_business_item_inventory after insert on public.business_account_item_cancellations
  for each row execute function public.release_cancelled_business_item_inventory();

create or replace function public.set_business_member_permissions(p_business_id uuid,p_user_id uuid,p_permissions jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'team.manage') then raise exception 'Team permission required' using errcode='42501'; end if;
  if jsonb_typeof(p_permissions)<>'object' or exists(select 1 from jsonb_each(p_permissions) permission where permission.key not in ('business.configure','team.manage','catalog.manage','orders.write','tables.write','inventory.write','inventory.adjust','expenses.write','notes.write','devices.authorize','devices.revoke','operations.review','cash.open','cash.collect','costs.read') or jsonb_typeof(permission.value)<>'boolean') then raise exception 'Permisos inválidos'; end if;
  update public.business_members set permissions=p_permissions,can_write=coalesce((p_permissions->>'orders.write')::boolean,false) where business_id=p_business_id and user_id=p_user_id;
  if not found then raise exception 'La persona no pertenece al negocio'; end if;
end;
$$;
revoke all on function public.set_business_member_permissions(uuid,uuid,jsonb) from public,anon;
grant execute on function public.set_business_member_permissions(uuid,uuid,jsonb) to authenticated;
