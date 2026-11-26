create or replace function public.set_business_member_permissions(p_business_id uuid,p_user_id uuid,p_permissions jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'team.manage') then raise exception 'Permiso de equipo requerido' using errcode='42501'; end if;
  if jsonb_typeof(p_permissions)<>'object' or exists(select 1 from jsonb_each(p_permissions) permission where permission.key not in ('business.configure','team.manage','catalog.manage','orders.write','tables.write','inventory.write','expenses.write','notes.write','devices.authorize','devices.revoke','operations.review','cash.open','cash.collect','costs.read') or jsonb_typeof(permission.value)<>'boolean') then raise exception 'Permisos inválidos'; end if;
  if not exists(select 1 from public.business_members where business_id=p_business_id and user_id=p_user_id) then raise exception 'La persona no pertenece al negocio' using errcode='P0002'; end if;
  if p_user_id=auth.uid() and coalesce((p_permissions->>'team.manage')::boolean,false)=false and not exists(select 1 from public.business_members where business_id=p_business_id and user_id<>p_user_id and coalesce((permissions->>'team.manage')::boolean,false)) then raise exception 'El negocio debe conservar una persona con permiso de equipo'; end if;
  update public.business_members set permissions=p_permissions,can_write=coalesce((p_permissions->>'orders.write')::boolean,false) where business_id=p_business_id and user_id=p_user_id;
end;
$$;
create function public.list_business_recipe_cost_inputs(p_business_id uuid)
returns table(item_id uuid,item_name text,base_unit text,purchase_amount_minor_units text,quantity_base text,created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'costs.read') then raise exception 'Permiso para consultar costos requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'notas'=any(enabled_modules)) then raise exception 'Notas está desactivado' using errcode='55000'; end if;
  return query select i.id,i.name,i.base_unit,m.purchase_amount_minor_units,m.quantity_base::text,m.created_at
    from public.business_inventory_movements m join public.business_inventory_items i on i.id=m.item_id
    where m.business_id=p_business_id and i.item_kind='ingredient' and m.movement_kind='purchase'
      and m.purchase_amount_minor_units is not null and m.quantity_base>0
    order by m.created_at desc;
end;
$$;
revoke all on function public.list_business_recipe_cost_inputs(uuid) from public,anon;
grant execute on function public.list_business_recipe_cost_inputs(uuid) to authenticated;
