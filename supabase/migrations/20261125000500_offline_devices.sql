alter table public.test_businesses
  add column offline_margin_hours integer not null default 12 check (offline_margin_hours between 0 and 48),
  add column offline_hard_limit_hours integer not null default 72 check (offline_hard_limit_hours between 12 and 168),
  add column configuration_revision integer not null default 1 check (configuration_revision > 0);

alter table public.test_operations drop constraint test_operations_body_check;
alter table public.test_operations add constraint test_operations_body_check check (
  jsonb_typeof(body) = 'object' and body ? 'label'
  and body - 'label' - 'attachmentPath' - 'originUserId' - 'originDeviceId' - 'reportedCreatedAt' = '{}'::jsonb
  and jsonb_typeof(body -> 'label') = 'string'
  and char_length(body ->> 'label') between 1 and 200
  and ((body ? 'originUserId') = (body ? 'originDeviceId'))
  and ((body ? 'originUserId') = (body ? 'reportedCreatedAt'))
  and (not (body ? 'originUserId') or (body ->> 'originUserId') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
  and (not (body ? 'originDeviceId') or char_length(body ->> 'originDeviceId') between 8 and 120)
  and (not (body ? 'reportedCreatedAt') or (body ->> 'reportedCreatedAt')::timestamptz is not null)
  and (not (body ? 'attachmentPath') or body ->> 'attachmentPath' = business_id::text || '/' || operation_id::text)
);

create or replace function public.create_test_operation(p_operation_id uuid, p_business_id uuid, p_body jsonb)
returns public.test_operations language plpgsql security definer set search_path = '' as $$
declare existing public.test_operations; created public.test_operations; origin_user_id uuid; origin_device_id text;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not (p_body ? 'originUserId') and not exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id and m.user_id = auth.uid() and m.can_write
  ) then raise exception 'Write permission required' using errcode = '42501'; end if;

  if (p_body ? 'originUserId') <> (p_body ? 'originDeviceId') or (p_body ? 'originUserId') <> (p_body ? 'reportedCreatedAt') then
    raise exception 'Offline actor, device and time must be supplied together' using errcode = '23514';
  end if;
  if p_body ? 'originUserId' then
    origin_user_id := (p_body ->> 'originUserId')::uuid;
    origin_device_id := p_body ->> 'originDeviceId';
    if not exists (
      select 1 from public.business_devices d
      where d.business_id = p_business_id and d.device_id = origin_device_id
        and (select auth.uid()) = any(d.authorized_user_ids || array[d.prepared_by])
    ) then raise exception 'Offline actor was not authorized on this device' using errcode = '42501'; end if;
  end if;

  select * into existing from public.test_operations where operation_id = p_operation_id for update;
  if found then
    if existing.business_id = p_business_id and existing.body = p_body then return existing; end if;
    raise exception 'Operation identifier already used' using errcode = '23505';
  end if;
  if p_body ? 'originUserId' and not exists (
    select 1 from public.business_devices d
    where d.business_id=p_business_id and d.device_id=origin_device_id
      and origin_user_id=any(d.authorized_user_ids)
      and d.authorization_snapshot #>> array['members',origin_user_id::text,'orders.write']='true'
      and (p_body ->> 'reportedCreatedAt')::timestamptz >= d.prepared_at
      and (p_body ->> 'reportedCreatedAt')::timestamptz <= d.expires_at
  ) then raise exception 'Offline actor was not authorized on this device' using errcode = '42501'; end if;
  insert into public.test_operations(operation_id, business_id, body, author_id)
    values (p_operation_id, p_business_id, p_body, auth.uid()) returning * into created;
  return created;
end;
$$;

create or replace function public.create_test_business(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare business_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if char_length(trim(p_name)) not between 1 and 120 then raise exception 'Nombre inválido'; end if;
  insert into public.test_businesses(name, created_by) values (trim(p_name), auth.uid()) returning id into business_id;
  insert into public.business_members(business_id,user_id,can_write,permissions)
    values (business_id,auth.uid(),true,'{"business.configure":true,"team.manage":true,"catalog.manage":true,"orders.write":true,"tables.write":true,"inventory.write":true,"expenses.write":true,"notes.write":true,"devices.authorize":true,"devices.revoke":true,"operations.review":true}'::jsonb);
  return business_id;
end;
$$;

create or replace function public.list_business_members(p_business_id uuid)
returns table(user_id uuid, email text, permissions jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id, 'team.manage') and not public.member_has_permission(p_business_id, 'devices.authorize') then
    raise exception 'Permiso para ver equipo requerido' using errcode = '42501';
  end if;
  return query select m.user_id,u.email::text,m.permissions from public.business_members m join auth.users u on u.id=m.user_id where m.business_id=p_business_id;
end;
$$;
revoke all on function public.list_business_members(uuid) from public, anon;
grant execute on function public.list_business_members(uuid) to authenticated;

create table public.business_devices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  device_id text not null check (char_length(device_id) between 8 and 120),
  name text not null check (char_length(name) between 1 and 120),
  status text not null check (status in ('authorized','revoked','lost')),
  authorized_user_ids uuid[] not null check (cardinality(authorized_user_ids) > 0),
  authorization_snapshot jsonb not null check (jsonb_typeof(authorization_snapshot)='object'),
  turn_ends_at timestamptz not null,
  expires_at timestamptz not null,
  prepared_at timestamptz not null default now(),
  prepared_by uuid not null references auth.users(id),
  revoked_at timestamptz,
  acknowledged_at timestamptz,
  lost_reason text,
  synced_revision integer not null default 0
);
alter table public.business_devices enable row level security;
revoke all on public.business_devices from anon, authenticated;

create function public.build_business_device_snapshot(p_business_id uuid,p_user_ids uuid[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'business',to_jsonb(b)-'created_by'-'first_amount_at',
    'members',coalesce((select jsonb_object_agg(m.user_id::text,m.permissions) from public.business_members m where m.business_id=b.id and m.user_id=any(p_user_ids)),'{}'::jsonb),
    'catalog',coalesce((select jsonb_agg(to_jsonb(p)-'created_at'-'updated_at') from public.business_products p where p.business_id=b.id and p.active),'[]'::jsonb),
    'openAccounts','[]'::jsonb,
    'resources',jsonb_build_object('scope','business','accounts','all-open')
  ) from public.test_businesses b where b.id=p_business_id;
$$;
revoke all on function public.build_business_device_snapshot(uuid,uuid[]) from public, anon, authenticated;

create or replace function public.update_business_setup(
  p_business_id uuid, p_name text, p_accent text, p_currency text, p_locale text,
  p_time_zone text, p_day_start time, p_enabled_modules text[]
) returns void language plpgsql security definer set search_path = '' as $$
declare previous_modules text[];
begin
  if not public.member_has_permission(p_business_id, 'business.configure') then raise exception 'Permiso de configuración requerido' using errcode = '42501'; end if;
  if char_length(trim(p_name)) not between 1 and 120 then raise exception 'Nombre inválido'; end if;
  if p_accent not in ('menta','lavanda','rosa') then raise exception 'Acento inválido'; end if;
  if p_currency !~ '^[A-Z]{3}$' then raise exception 'Moneda inválida'; end if;
  if p_locale not in ('es-CO','es-MX','es-ES','en-US') then raise exception 'Formato regional inválido'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name=p_time_zone) then raise exception 'Zona horaria inválida'; end if;
  if not (p_enabled_modules <@ array['pedidos','mesas','inventario','gastos','notas']::text[]) then raise exception 'Módulo inválido'; end if;
  if 'mesas'=any(p_enabled_modules) and not ('pedidos'=any(p_enabled_modules)) then raise exception 'Mesas requiere Pedidos'; end if;
  select enabled_modules into previous_modules from public.test_businesses where id=p_business_id;
  if previous_modules is not null and exists (select 1 from unnest(previous_modules) old_module where not (old_module=any(p_enabled_modules)))
    and exists (select 1 from public.business_devices d join public.test_businesses b on b.id=d.business_id
      where d.business_id=p_business_id and ((d.status='authorized' and d.synced_revision < b.configuration_revision)
        or (d.status='revoked' and d.acknowledged_at is null))) then
    raise exception 'No se puede desactivar un módulo hasta que cada celular preparado sincronice o sea declarado perdido' using errcode = '55000';
  end if;
  update public.test_businesses set name=trim(p_name),accent=p_accent,currency=p_currency,locale=p_locale,
    time_zone=p_time_zone,operational_day_start=p_day_start,enabled_modules=p_enabled_modules,
    configuration_revision=configuration_revision+1
  where id=p_business_id and (first_amount_at is null or currency=p_currency);
  if not found then raise exception 'La moneda ya está fijada o el negocio no existe' using errcode = '22023'; end if;
end;
$$;
revoke all on function public.update_business_setup(uuid,text,text,text,text,text,time,text[]) from public, anon;
grant execute on function public.update_business_setup(uuid,text,text,text,text,text,time,text[]) to authenticated;

create or replace function public.set_business_member_permissions(p_business_id uuid, p_user_id uuid, p_permissions jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id, 'team.manage') then
    raise exception 'Permiso de equipo requerido' using errcode = '42501';
  end if;
  if jsonb_typeof(p_permissions) <> 'object' or exists (
    select 1 from jsonb_each(p_permissions) as permission
    where permission.key not in ('business.configure','team.manage','catalog.manage','orders.write','tables.write','inventory.write','expenses.write','notes.write','devices.authorize','devices.revoke','operations.review')
      or jsonb_typeof(permission.value) <> 'boolean'
  ) then raise exception 'Permisos inválidos'; end if;
  if not exists (select 1 from public.business_members where business_id = p_business_id and user_id = p_user_id) then
    raise exception 'La persona no pertenece al negocio' using errcode = 'P0002';
  end if;
  if p_user_id = (select auth.uid()) and coalesce((p_permissions ->> 'team.manage')::boolean, false) = false
    and not exists (select 1 from public.business_members where business_id = p_business_id and user_id <> p_user_id and coalesce((permissions ->> 'team.manage')::boolean, false)) then
    raise exception 'El negocio debe conservar una persona con permiso de equipo';
  end if;
  update public.business_members set permissions = p_permissions,
    can_write = coalesce((p_permissions ->> 'orders.write')::boolean, false)
  where business_id = p_business_id and user_id = p_user_id;
  update public.test_businesses set configuration_revision=configuration_revision+1 where id=p_business_id;
end;
$$;

create function public.prepare_business_device(
  p_business_id uuid, p_device_id text, p_name text, p_user_ids uuid[], p_turn_ends_at timestamptz
) returns public.business_devices language plpgsql security definer set search_path = '' as $$
declare result public.business_devices; margin integer; hard_limit integer; snapshot jsonb;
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
  select offline_margin_hours, offline_hard_limit_hours into margin, hard_limit
  from public.test_businesses where id=p_business_id;
  if not found then raise exception 'Negocio no encontrado' using errcode = 'P0002'; end if;
  if p_turn_ends_at <= now() then raise exception 'El turno debe terminar en el futuro'; end if;
  if p_turn_ends_at > now() + make_interval(hours => hard_limit) then raise exception 'El turno supera el límite configurado'; end if;
  snapshot := public.build_business_device_snapshot(p_business_id,p_user_ids);
  insert into public.business_devices(business_id,device_id,name,status,authorized_user_ids,authorization_snapshot,turn_ends_at,expires_at,prepared_by)
  values (p_business_id,p_device_id,trim(p_name),'authorized',p_user_ids,snapshot,p_turn_ends_at,
    least(p_turn_ends_at + make_interval(hours => margin), now() + make_interval(hours => hard_limit)),auth.uid())
  returning * into result;
  return result;
end;
$$;
revoke all on function public.prepare_business_device(uuid,text,text,uuid[],timestamptz) from public, anon;
grant execute on function public.prepare_business_device(uuid,text,text,uuid[],timestamptz) to authenticated;

create function public.list_business_devices(p_business_id uuid)
returns setof public.business_devices language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id, 'devices.authorize') and not public.member_has_permission(p_business_id, 'devices.revoke') then
    raise exception 'Permiso de gestión de celulares requerido' using errcode = '42501';
  end if;
  return query select * from public.business_devices where business_id=p_business_id order by prepared_at desc;
end;
$$;
revoke all on function public.list_business_devices(uuid) from public, anon;
grant execute on function public.list_business_devices(uuid) to authenticated;

create function public.get_business_device_authorization(p_business_id uuid,p_device_id text)
returns table(status text,expires_at timestamptz,revoked_at timestamptz,acknowledged_at timestamptz) language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.business_members m where m.business_id=p_business_id and m.user_id=(select auth.uid())) then
    raise exception 'Membresía requerida' using errcode = '42501';
  end if;
  return query select d.status,d.expires_at,d.revoked_at,d.acknowledged_at from public.business_devices d
  where d.business_id=p_business_id and d.device_id=p_device_id
  order by d.prepared_at desc limit 1;
  if not found then raise exception 'Este celular no tiene autorización para el negocio' using errcode = '42501'; end if;
end;
$$;
revoke all on function public.get_business_device_authorization(uuid,text) from public, anon;
grant execute on function public.get_business_device_authorization(uuid,text) to authenticated;

create function public.acknowledge_business_device_revocation(p_business_id uuid,p_device_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.business_devices set acknowledged_at=now()
  where id=(select d.id from public.business_devices d where d.business_id=p_business_id and d.device_id=p_device_id
    and (select auth.uid())=any(d.authorized_user_ids) order by d.prepared_at desc limit 1)
    and status='revoked' and acknowledged_at is null;
  if not found then raise exception 'No hay una revocación pendiente para este celular' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function public.acknowledge_business_device_revocation(uuid,text) from public, anon;
grant execute on function public.acknowledge_business_device_revocation(uuid,text) to authenticated;

create function public.acknowledge_business_device_sync(p_business_id uuid,p_device_id text,p_revision integer,p_snapshot jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.business_devices d set synced_revision=p_revision,authorization_snapshot=p_snapshot
  from public.test_businesses b
  where d.business_id=p_business_id and d.device_id=p_device_id and b.id=d.business_id
    and (select auth.uid())=any(d.authorized_user_ids || array[d.prepared_by]) and d.status<>'lost'
    and b.configuration_revision=p_revision
    and p_snapshot=public.build_business_device_snapshot(b.id,d.authorized_user_ids);
  if not found then raise exception 'Este celular no puede confirmar esa revisión de configuración' using errcode = '40001'; end if;
end;
$$;
revoke all on function public.acknowledge_business_device_sync(uuid,text,integer,jsonb) from public, anon;
grant execute on function public.acknowledge_business_device_sync(uuid,text,integer,jsonb) to authenticated;

create function public.get_business_device_snapshot(p_business_id uuid,p_device_id text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not exists (select 1 from public.business_devices d where d.business_id=p_business_id and d.device_id=p_device_id
    and (select auth.uid())=any(d.authorized_user_ids || array[d.prepared_by]) and d.status<>'lost') then
    raise exception 'Este celular no está autorizado para recibir configuración' using errcode = '42501';
  end if;
  select jsonb_build_object('revision',b.configuration_revision,
    'snapshot',public.build_business_device_snapshot(b.id,d.authorized_user_ids)) into result
  from public.test_businesses b join public.business_devices d on d.business_id=b.id
  where b.id=p_business_id and d.device_id=p_device_id order by d.prepared_at desc limit 1;
  return result;
end;
$$;
revoke all on function public.get_business_device_snapshot(uuid,text) from public, anon;
grant execute on function public.get_business_device_snapshot(uuid,text) to authenticated;

create function public.revoke_business_device(p_business_id uuid,p_device_id uuid,p_lost boolean,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_lost then
    if not public.member_has_permission(p_business_id, 'devices.revoke') then raise exception 'Permiso para declarar un celular perdido requerido' using errcode = '42501'; end if;
    if char_length(trim(p_reason)) not between 1 and 500 then raise exception 'Escribe el motivo de pérdida'; end if;
  elsif not public.member_has_permission(p_business_id, 'devices.revoke') then
    raise exception 'Permiso para revocar celulares requerido' using errcode = '42501';
  end if;
  update public.business_devices set status=case when p_lost then 'lost' else 'revoked' end,
    revoked_at=now(),lost_reason=case when p_lost then trim(p_reason) else null end
  where business_id=p_business_id and id=p_device_id and status='authorized';
  if not found then raise exception 'Celular no encontrado o ya revocado' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function public.revoke_business_device(uuid,uuid,boolean,text) from public, anon;
grant execute on function public.revoke_business_device(uuid,uuid,boolean,text) to authenticated;

create function public.update_offline_authorization_limits(p_business_id uuid,p_margin_hours integer,p_hard_limit_hours integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id, 'business.configure') then raise exception 'Permiso de configuración requerido' using errcode = '42501'; end if;
  if p_margin_hours not between 0 and 48 or p_hard_limit_hours not between 12 and 168 or p_margin_hours > p_hard_limit_hours then
    raise exception 'Margen o límite de autorización inválido';
  end if;
  update public.test_businesses set offline_margin_hours=p_margin_hours,offline_hard_limit_hours=p_hard_limit_hours where id=p_business_id;
  if not found then raise exception 'Negocio no encontrado' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function public.update_offline_authorization_limits(uuid,integer,integer) from public, anon;
grant execute on function public.update_offline_authorization_limits(uuid,integer,integer) to authenticated;
