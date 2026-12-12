-- The business accent becomes one of the frame palettes. Lavanda has no palette; Ciruela is the closest.
alter table public.test_businesses drop constraint test_businesses_accent_check;
update public.test_businesses set accent='ciruela' where accent='lavanda';
alter table public.test_businesses add constraint test_businesses_accent_check check (accent in (
  'cuaderno','terracota','salvia','porcelana','pizarra','ciruela','mostaza','bruma','lino','nube','rosa','menta'
));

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
  if not (p_enabled_modules <@ array['pedidos','mesas','inventario','gastos','notas']::text[]) then raise exception 'Módulo inválido'; end if;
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
