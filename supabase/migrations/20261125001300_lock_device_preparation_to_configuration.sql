create or replace function public.prepare_business_device(
  p_business_id uuid, p_device_id text, p_name text, p_user_ids uuid[], p_turn_ends_at timestamptz
) returns public.business_devices language plpgsql security definer set search_path = '' as $$
declare current_business public.test_businesses; result public.business_devices; snapshot jsonb;
begin
  if not public.member_has_permission(p_business_id, 'devices.authorize') then
    raise exception 'Permiso para autorizar celulares requerido' using errcode = '42501';
  end if;
  if char_length(p_device_id) not between 8 and 120 or char_length(trim(p_name)) not between 1 and 120 then raise exception 'Celular inválido'; end if;
  if cardinality(p_user_ids) = 0 or exists (
    select 1 from unnest(p_user_ids) person_id where not exists (
      select 1 from public.business_members m where m.business_id=p_business_id and m.user_id=person_id
    )
  ) then raise exception 'Selecciona personas que pertenezcan al negocio'; end if;
  select * into current_business from public.test_businesses where id=p_business_id for update;
  if not found then raise exception 'Negocio no encontrado' using errcode = 'P0002'; end if;
  if not public.member_has_permission(p_business_id, 'devices.authorize') then raise exception 'Permiso para autorizar celulares requerido' using errcode = '42501'; end if;
  if p_turn_ends_at <= now() then raise exception 'El turno debe terminar en el futuro'; end if;
  if p_turn_ends_at > now() + make_interval(hours => current_business.offline_hard_limit_hours) then raise exception 'El turno supera el límite configurado'; end if;
  snapshot := public.build_business_device_snapshot(p_business_id,p_user_ids);
  insert into public.business_devices(business_id,device_id,name,status,authorized_user_ids,authorization_snapshot,turn_ends_at,expires_at,prepared_by)
  values (p_business_id,p_device_id,trim(p_name),'authorized',p_user_ids,snapshot,p_turn_ends_at,
    least(p_turn_ends_at + make_interval(hours => current_business.offline_margin_hours), now() + make_interval(hours => current_business.offline_hard_limit_hours)),auth.uid())
  returning * into result;
  return result;
end;
$$;
revoke all on function public.prepare_business_device(uuid,text,text,uuid[],timestamptz) from public, anon;
grant execute on function public.prepare_business_device(uuid,text,text,uuid[],timestamptz) to authenticated;
comment on function public.prepare_business_device(uuid,text,text,uuid[],timestamptz) is 'Locks the business row before reading configuration and building the snapshot so device preparation serializes with sensitive configuration changes.';

create or replace function public.update_business_cash_entry_mode(p_business_id uuid,p_mode text)
returns void language plpgsql security definer set search_path = '' as $$
declare current_business public.test_businesses;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if p_mode not in ('exact','received') then raise exception 'Modo de cobro inválido'; end if;
  select * into current_business from public.test_businesses where id=p_business_id for update;
  if not found then raise exception 'Negocio no encontrado' using errcode='P0002'; end if;
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if current_business.cash_entry_mode=p_mode then return; end if;
  perform public.assert_business_devices_synced(p_business_id);
  update public.test_businesses set cash_entry_mode=p_mode,configuration_revision=configuration_revision+1 where id=p_business_id;
end;
$$;
revoke all on function public.update_business_cash_entry_mode(uuid,text) from public,anon;
grant execute on function public.update_business_cash_entry_mode(uuid,text) to authenticated;

create or replace function public.update_business_refund_mode(p_business_id uuid,p_mode text)
returns void language plpgsql security definer set search_path = '' as $$
declare current_business public.test_businesses;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if p_mode not in ('disabled','total_only','total_and_items') then raise exception 'Configuración de reembolsos inválida'; end if;
  select * into current_business from public.test_businesses where id=p_business_id for update;
  if not found then raise exception 'Negocio no encontrado' using errcode='P0002'; end if;
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if current_business.refund_mode=p_mode then return; end if;
  perform public.assert_business_devices_synced(p_business_id);
  update public.test_businesses set refund_mode=p_mode,configuration_revision=configuration_revision+1 where id=p_business_id;
end;
$$;
revoke all on function public.update_business_refund_mode(uuid,text) from public,anon;
grant execute on function public.update_business_refund_mode(uuid,text) to authenticated;

create or replace function public.update_business_payment_timing(p_business_id uuid,p_service_mode text,p_timing text)
returns void language plpgsql security definer set search_path = '' as $$
declare current_business public.test_businesses;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if p_service_mode not in ('counter','takeout') or p_timing not in ('before_service','after_service') then raise exception 'Momento de cobro inválido'; end if;
  select * into current_business from public.test_businesses where id=p_business_id for update;
  if not found then raise exception 'Negocio no encontrado' using errcode='P0002'; end if;
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if (p_service_mode='counter' and current_business.counter_payment_timing=p_timing)
    or (p_service_mode='takeout' and current_business.takeout_payment_timing=p_timing) then return; end if;
  perform public.assert_business_devices_synced(p_business_id);
  if p_service_mode='counter' then update public.test_businesses set counter_payment_timing=p_timing,configuration_revision=configuration_revision+1 where id=p_business_id;
  else update public.test_businesses set takeout_payment_timing=p_timing,configuration_revision=configuration_revision+1 where id=p_business_id;
  end if;
end;
$$;
revoke all on function public.update_business_payment_timing(uuid,text,text) from public,anon;
grant execute on function public.update_business_payment_timing(uuid,text,text) to authenticated;

create or replace function public.update_business_sales_rules(p_business_id uuid,p_cash_mode text,p_counter_timing text,p_takeout_timing text,p_refund_mode text)
returns void language plpgsql security definer set search_path = '' as $$
declare current_business public.test_businesses;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if p_cash_mode not in ('exact','received') or p_counter_timing not in ('before_service','after_service')
    or p_takeout_timing not in ('before_service','after_service') or p_refund_mode not in ('disabled','total_only','total_and_items') then
    raise exception 'Reglas de venta inválidas';
  end if;
  select * into current_business from public.test_businesses where id=p_business_id for update;
  if not found then raise exception 'Negocio no encontrado' using errcode='P0002'; end if;
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if current_business.cash_entry_mode=p_cash_mode and current_business.counter_payment_timing=p_counter_timing
    and current_business.takeout_payment_timing=p_takeout_timing and current_business.refund_mode=p_refund_mode then return; end if;
  perform public.assert_business_devices_synced(p_business_id);
  update public.test_businesses set cash_entry_mode=p_cash_mode,counter_payment_timing=p_counter_timing,
    takeout_payment_timing=p_takeout_timing,refund_mode=p_refund_mode,configuration_revision=configuration_revision+1
    where id=p_business_id;
end;
$$;
revoke all on function public.update_business_sales_rules(uuid,text,text,text,text) from public,anon;
grant execute on function public.update_business_sales_rules(uuid,text,text,text,text) to authenticated;

create or replace function public.set_business_member_permissions(p_business_id uuid,p_user_id uuid,p_permissions jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare locked_business uuid;
begin
  select id into locked_business from public.test_businesses where id=p_business_id for update;
  if not found then raise exception 'Negocio no encontrado' using errcode='P0002'; end if;
  if not public.member_has_permission(p_business_id,'team.manage') then raise exception 'Permiso de equipo requerido' using errcode='42501'; end if;
  if jsonb_typeof(p_permissions)<>'object' or exists(
    select 1 from jsonb_each(p_permissions) as permission
    where permission.key not in ('business.configure','team.manage','catalog.manage','orders.write','tables.write','inventory.write','expenses.write','notes.write','devices.authorize','devices.revoke','operations.review')
      or jsonb_typeof(permission.value)<>'boolean'
  ) then raise exception 'Permisos inválidos'; end if;
  if not exists(select 1 from public.business_members where business_id=p_business_id and user_id=p_user_id) then raise exception 'La persona no pertenece al negocio' using errcode='P0002'; end if;
  if p_user_id=auth.uid() and coalesce((p_permissions->>'team.manage')::boolean,false)=false
    and not exists(select 1 from public.business_members where business_id=p_business_id and user_id<>p_user_id and coalesce((permissions->>'team.manage')::boolean,false)) then
    raise exception 'El negocio debe conservar una persona con permiso de equipo';
  end if;
  update public.business_members set permissions=p_permissions,can_write=coalesce((p_permissions->>'orders.write')::boolean,false)
    where business_id=p_business_id and user_id=p_user_id;
  update public.test_businesses set configuration_revision=configuration_revision+1 where id=p_business_id;
end;
$$;
revoke all on function public.set_business_member_permissions(uuid,uuid,jsonb) from public,anon;
grant execute on function public.set_business_member_permissions(uuid,uuid,jsonb) to authenticated;
