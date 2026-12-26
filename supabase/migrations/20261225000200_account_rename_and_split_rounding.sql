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
    moved_delivered:=floor(source_item.delivered_quantity::numeric*moved_quantity/source_item.quantity);
    -- Ready and delivered units are disjoint: round them together so neither side exceeds its quantity.
    moved_ready:=floor((source_item.ready_quantity+source_item.delivered_quantity)::numeric*moved_quantity/source_item.quantity)-moved_delivered;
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

create function public.rename_business_account(p_business_id uuid,p_device_id text,p_actor_id uuid,p_account_id uuid,p_name text)
returns public.business_accounts language plpgsql security definer set search_path = '' as $$
declare renamed public.business_accounts;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'orders.write') then raise exception 'Permiso para registrar ventas requerido' using errcode='42501'; end if;
  if char_length(trim(p_name)) not between 1 and 120 then raise exception 'Cuenta inválida'; end if;
  update public.business_accounts set name=trim(p_name) where id=p_account_id and business_id=p_business_id and status='open' returning * into renamed;
  if not found then raise exception 'Solo se cambia el nombre de una cuenta abierta'; end if;
  return renamed;
end $$;
revoke all on function public.rename_business_account(uuid,text,uuid,uuid,text) from public, anon;
grant execute on function public.rename_business_account(uuid,text,uuid,uuid,text) to authenticated;
