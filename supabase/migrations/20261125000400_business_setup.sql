alter table public.test_businesses
  add column accent text not null default 'menta' check (accent in ('menta', 'lavanda', 'rosa')),
  add column currency text not null default 'COP' check (currency ~ '^[A-Z]{3}$'),
  add column locale text not null default 'es-CO',
  add column time_zone text not null default 'America/Bogota',
  add column operational_day_start time not null default '00:00',
  add column enabled_modules text[] not null default array['pedidos']::text[]
    check (enabled_modules <@ array['pedidos','mesas','inventario','gastos','notas']::text[]),
  add column first_amount_at timestamptz;

alter table public.business_members
  add column permissions jsonb not null default '{}'::jsonb check (jsonb_typeof(permissions) = 'object');

update public.business_members
set permissions = '{"business.configure":true,"team.manage":true,"catalog.manage":true,"orders.write":true,"tables.write":true,"inventory.write":true,"expenses.write":true,"notes.write":true}'::jsonb
where can_write;

create or replace function public.create_test_business(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare business_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if char_length(trim(p_name)) not between 1 and 120 then raise exception 'Nombre inválido'; end if;
  insert into public.test_businesses(name, created_by) values (trim(p_name), auth.uid()) returning id into business_id;
  insert into public.business_members(business_id,user_id,can_write,permissions)
    values (business_id,auth.uid(),true,'{"business.configure":true,"team.manage":true,"catalog.manage":true,"orders.write":true,"tables.write":true,"inventory.write":true,"expenses.write":true,"notes.write":true}'::jsonb);
  return business_id;
end;
$$;

create table public.business_products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  price_minor_units text not null check (price_minor_units ~ '^(0|[1-9][0-9]*)$'),
  sale_mode text not null check (sale_mode in ('quantity','amount')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.business_products enable row level security;
revoke all on public.business_products from anon, authenticated;
grant select on public.business_products to authenticated;

create function public.member_has_permission(p_business_id uuid, p_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id and m.user_id = (select auth.uid())
      and coalesce((m.permissions ->> p_permission)::boolean, false)
  );
$$;
revoke all on function public.member_has_permission(uuid, text) from public, anon;
grant execute on function public.member_has_permission(uuid, text) to authenticated;

create policy members_read_team on public.business_members for select to authenticated
  using (user_id = (select auth.uid()) or public.member_has_permission(business_id, 'team.manage'));
create policy products_read_member on public.business_products for select to authenticated
  using (exists (select 1 from public.business_members m where m.business_id = business_products.business_id and m.user_id = (select auth.uid())));

create function public.update_business_setup(
  p_business_id uuid, p_name text, p_accent text, p_currency text, p_locale text,
  p_time_zone text, p_day_start time, p_enabled_modules text[]
) returns void language plpgsql security definer set search_path = '' as $$
declare previous_modules text[];
begin
  if not public.member_has_permission(p_business_id, 'business.configure') then
    raise exception 'Permiso de configuración requerido' using errcode = '42501';
  end if;
  if char_length(trim(p_name)) not between 1 and 120 then raise exception 'Nombre inválido'; end if;
  if p_accent not in ('menta','lavanda','rosa') then raise exception 'Acento inválido'; end if;
  if p_currency !~ '^[A-Z]{3}$' then raise exception 'Moneda inválida'; end if;
  if p_locale not in ('es-CO','es-MX','es-ES','en-US') then raise exception 'Formato regional inválido'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_time_zone) then raise exception 'Zona horaria inválida'; end if;
  if not (p_enabled_modules <@ array['pedidos','mesas','inventario','gastos','notas']::text[]) then raise exception 'Módulo inválido'; end if;
  if 'mesas' = any(p_enabled_modules) and not ('pedidos' = any(p_enabled_modules)) then
    raise exception 'Mesas requiere Pedidos';
  end if;
  select enabled_modules into previous_modules from public.test_businesses where id = p_business_id;
  if previous_modules is not null and exists (
    select 1 from unnest(previous_modules) old_module where not (old_module = any(p_enabled_modules))
  ) then
    raise exception 'No se puede desactivar un módulo hasta verificar pendientes en todos los dispositivos preparados' using errcode = '55000';
  end if;
  update public.test_businesses set
    name = trim(p_name), accent = p_accent, currency = p_currency, locale = p_locale,
    time_zone = p_time_zone, operational_day_start = p_day_start, enabled_modules = p_enabled_modules
  where id = p_business_id and (first_amount_at is null or currency = p_currency);
  if not found then raise exception 'La moneda ya está fijada o el negocio no existe' using errcode = '22023'; end if;
end;
$$;
revoke all on function public.update_business_setup(uuid,text,text,text,text,text,time,text[]) from public, anon;
grant execute on function public.update_business_setup(uuid,text,text,text,text,text,time,text[]) to authenticated;

create function public.add_business_member_by_email(p_business_id uuid, p_email text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target_id uuid;
begin
  if not public.member_has_permission(p_business_id, 'team.manage') then
    raise exception 'Permiso de equipo requerido' using errcode = '42501';
  end if;
  select id into target_id from auth.users where lower(email) = lower(trim(p_email)) and email is not null limit 1;
  if target_id is null then raise exception 'La persona debe crear una cuenta antes de añadirla' using errcode = 'P0002'; end if;
  insert into public.business_members (business_id, user_id, can_write, permissions)
    values (p_business_id, target_id, false, '{}'::jsonb)
    on conflict (business_id, user_id) do nothing;
  return target_id;
end;
$$;
revoke all on function public.add_business_member_by_email(uuid,text) from public, anon;
grant execute on function public.add_business_member_by_email(uuid,text) to authenticated;

create function public.list_business_members(p_business_id uuid)
returns table(user_id uuid, email text, permissions jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id, 'team.manage') then
    raise exception 'Permiso de equipo requerido' using errcode = '42501';
  end if;
  return query select m.user_id, u.email::text, m.permissions
    from public.business_members m join auth.users u on u.id=m.user_id where m.business_id=p_business_id;
end;
$$;
revoke all on function public.list_business_members(uuid) from public, anon;
grant execute on function public.list_business_members(uuid) to authenticated;

create function public.set_business_member_permissions(p_business_id uuid, p_user_id uuid, p_permissions jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id, 'team.manage') then
    raise exception 'Permiso de equipo requerido' using errcode = '42501';
  end if;
  if jsonb_typeof(p_permissions) <> 'object' or exists (
    select 1 from jsonb_each(p_permissions) as permission
    where permission.key not in ('business.configure','team.manage','catalog.manage','orders.write','tables.write','inventory.write','expenses.write','notes.write')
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
end;
$$;
revoke all on function public.set_business_member_permissions(uuid,uuid,jsonb) from public, anon;
grant execute on function public.set_business_member_permissions(uuid,uuid,jsonb) to authenticated;

create function public.save_business_product(
  p_business_id uuid, p_product_id uuid, p_name text, p_price_minor_units text,
  p_sale_mode text, p_active boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id, 'catalog.manage') then
    raise exception 'Permiso de catálogo requerido' using errcode = '42501';
  end if;
  if char_length(trim(p_name)) not between 1 and 120 or p_price_minor_units !~ '^(0|[1-9][0-9]*)$' or char_length(p_price_minor_units) > 30 or p_sale_mode not in ('quantity','amount') then
    raise exception 'Producto inválido';
  end if;
  if p_product_id is null then
    insert into public.business_products(business_id,name,price_minor_units,sale_mode,active)
      values(p_business_id,trim(p_name),p_price_minor_units,p_sale_mode,p_active) returning id into p_product_id;
  else
    update public.business_products set name=trim(p_name),price_minor_units=p_price_minor_units,sale_mode=p_sale_mode,active=p_active,updated_at=now()
      where id=p_product_id and business_id=p_business_id;
    if not found then raise exception 'Producto no encontrado' using errcode = 'P0002'; end if;
  end if;
  return p_product_id;
end;
$$;
revoke all on function public.save_business_product(uuid,uuid,text,text,text,boolean) from public, anon;
grant execute on function public.save_business_product(uuid,uuid,text,text,text,boolean) to authenticated;
