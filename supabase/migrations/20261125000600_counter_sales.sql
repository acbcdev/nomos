alter table public.business_products
  add constraint business_products_price_length check (char_length(price_minor_units) <= 30);
alter table public.test_businesses
  add column cash_entry_mode text not null default 'received' check (cash_entry_mode in ('exact','received'));

alter table public.business_members alter column permissions set default '{}'::jsonb;

create table public.business_cash_registers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  opening_operation_id uuid not null unique,
  opening_amount_minor_units text not null check (opening_amount_minor_units ~ '^(0|[1-9][0-9]*)$' and char_length(opening_amount_minor_units)<=30),
  participating_device_ids text[] not null check (cardinality(participating_device_ids)>0),
  status text not null default 'open' check (status in ('open','closed')),
  opened_by uuid not null references auth.users(id),
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);
create unique index one_open_cash_register_per_business on public.business_cash_registers(business_id) where status='open';
alter table public.business_cash_registers enable row level security;
revoke all on public.business_cash_registers from anon, authenticated;

create table public.business_accounts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  register_id uuid not null references public.business_cash_registers(id),
  opening_operation_id uuid not null unique,
  linked_from uuid references public.business_accounts(id),
  name text not null check (char_length(trim(name)) between 1 and 120),
  service_mode text not null check (service_mode in ('counter','takeout')),
  cash_entry_mode_at_open text not null check (cash_entry_mode_at_open in ('exact','received')),
  status text not null default 'open' check (status in ('open','paid','cancelled')),
  cancellation_operation_id uuid unique,
  cancellation_reason text,
  service_status text not null default 'pending' check (service_status in ('pending','completed')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
alter table public.business_accounts enable row level security;
revoke all on public.business_accounts from anon, authenticated;

create table public.business_account_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  account_id uuid not null references public.business_accounts(id),
  operation_id uuid not null unique,
  delivery_operation_id uuid unique,
  delivered_at timestamptz,
  product_id uuid not null references public.business_products(id),
  product_name text not null,
  sale_mode text not null check (sale_mode in ('quantity','amount')),
  quantity integer,
  unit_price_minor_units text not null check (unit_price_minor_units ~ '^(0|[1-9][0-9]*)$' and char_length(unit_price_minor_units)<=30),
  line_total_minor_units text not null check (line_total_minor_units ~ '^(0|[1-9][0-9]*)$' and char_length(line_total_minor_units)<=30),
  service_status text not null check (service_status in ('pending','delivered')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  check ((sale_mode='quantity' and quantity>0) or (sale_mode='amount' and quantity is null))
);
alter table public.business_account_items enable row level security;
revoke all on public.business_account_items from anon, authenticated;

create table public.business_account_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  account_id uuid not null unique references public.business_accounts(id),
  register_id uuid not null references public.business_cash_registers(id),
  operation_id uuid not null unique,
  total_minor_units text not null check (total_minor_units ~ '^(0|[1-9][0-9]*)$'),
  received_minor_units text not null check (received_minor_units ~ '^(0|[1-9][0-9]*)$'),
  change_minor_units text not null check (change_minor_units ~ '^(0|[1-9][0-9]*)$'),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.business_account_payments enable row level security;
revoke all on public.business_account_payments from anon, authenticated;

create or replace function public.create_test_business(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare business_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if char_length(trim(p_name)) not between 1 and 120 then raise exception 'Nombre inválido'; end if;
  insert into public.test_businesses(name, created_by) values (trim(p_name), auth.uid()) returning id into business_id;
  insert into public.business_members(business_id,user_id,can_write,permissions)
    values (business_id,auth.uid(),true,'{"business.configure":true,"team.manage":true,"catalog.manage":true,"orders.write":true,"tables.write":true,"inventory.write":true,"expenses.write":true,"notes.write":true,"devices.authorize":true,"devices.revoke":true,"operations.review":true,"cash.open":true,"cash.collect":true}'::jsonb);
  return business_id;
end;
$$;

create or replace function public.set_business_member_permissions(p_business_id uuid, p_user_id uuid, p_permissions jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id, 'team.manage') then raise exception 'Permiso de equipo requerido' using errcode = '42501'; end if;
  if jsonb_typeof(p_permissions) <> 'object' or exists (
    select 1 from jsonb_each(p_permissions) as permission
    where permission.key not in ('business.configure','team.manage','catalog.manage','orders.write','tables.write','inventory.write','expenses.write','notes.write','devices.authorize','devices.revoke','operations.review','cash.open','cash.collect')
      or jsonb_typeof(permission.value) <> 'boolean'
  ) then raise exception 'Permisos inválidos'; end if;
  if not exists (select 1 from public.business_members where business_id=p_business_id and user_id=p_user_id) then raise exception 'La persona no pertenece al negocio' using errcode = 'P0002'; end if;
  if p_user_id=(select auth.uid()) and coalesce((p_permissions->>'team.manage')::boolean,false)=false
    and not exists(select 1 from public.business_members where business_id=p_business_id and user_id<>p_user_id and coalesce((permissions->>'team.manage')::boolean,false)) then
    raise exception 'El negocio debe conservar una persona con permiso de equipo';
  end if;
  update public.business_members set permissions=p_permissions,can_write=coalesce((p_permissions->>'orders.write')::boolean,false)
    where business_id=p_business_id and user_id=p_user_id;
  update public.test_businesses set configuration_revision=configuration_revision+1 where id=p_business_id;
end;
$$;

create function public.update_business_cash_entry_mode(p_business_id uuid,p_mode text)
returns void language plpgsql security definer set search_path = '' as $$
declare current_mode text;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if p_mode not in ('exact','received') then raise exception 'Modo de cobro inválido'; end if;
  select cash_entry_mode into current_mode from public.test_businesses where id=p_business_id;
  if not found then raise exception 'Negocio no encontrado' using errcode='P0002'; end if;
  if current_mode=p_mode then return; end if;
  if exists(select 1 from public.business_devices d join public.test_businesses b on b.id=d.business_id
    where d.business_id=p_business_id and ((d.status='authorized' and d.synced_revision<b.configuration_revision)
      or (d.status='revoked' and d.acknowledged_at is null))) then
    raise exception 'Cambio pendiente: sincroniza o excluye los celulares preparados' using errcode='55000';
  end if;
  update public.test_businesses set cash_entry_mode=p_mode,configuration_revision=configuration_revision+1 where id=p_business_id;
end;
$$;
revoke all on function public.update_business_cash_entry_mode(uuid,text) from public, anon;
grant execute on function public.update_business_cash_entry_mode(uuid,text) to authenticated;

create function public.device_actor_has_permission(p_business_id uuid,p_device_id text,p_actor_id uuid,p_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.business_devices d
    where d.business_id=p_business_id and d.device_id=p_device_id and d.status='authorized' and d.expires_at>now()
      and p_actor_id=any(d.authorized_user_ids)
      and (select auth.uid())=any(d.authorized_user_ids || array[d.prepared_by])
      and d.authorization_snapshot #>> array['members',p_actor_id::text,p_permission]='true');
$$;
revoke all on function public.device_actor_has_permission(uuid,text,uuid,text) from public, anon;
grant execute on function public.device_actor_has_permission(uuid,text,uuid,text) to authenticated;

create function public.list_cash_participant_devices(p_business_id uuid)
returns table(device_id text,name text,expires_at timestamptz) language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'cash.open') then
    raise exception 'Permiso de apertura de caja requerido' using errcode='42501';
  end if;
  return query select d.device_id,d.name,d.expires_at from public.business_devices d
    where d.business_id=p_business_id and d.status='authorized' and d.expires_at>now()
      and exists(select 1 from unnest(d.authorized_user_ids) actor where d.authorization_snapshot #>> array['members',actor::text,'cash.collect']='true')
    order by d.name;
end;
$$;
revoke all on function public.list_cash_participant_devices(uuid) from public, anon;
grant execute on function public.list_cash_participant_devices(uuid) to authenticated;

create function public.open_business_cash(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_opening_amount text,p_participating_device_ids text[])
returns public.business_cash_registers language plpgsql security definer set search_path = '' as $$
declare existing public.business_cash_registers; created public.business_cash_registers;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.open') then raise exception 'Permiso de apertura de caja requerido' using errcode='42501'; end if;
  if p_opening_amount !~ '^(0|[1-9][0-9]*)$' or char_length(p_opening_amount)>30 then raise exception 'Fondo inicial inválido'; end if;
  if cardinality(p_participating_device_ids)=0 or exists(select 1 from unnest(p_participating_device_ids) d where not exists(
    select 1 from public.business_devices x where x.business_id=p_business_id and x.device_id=d and x.status='authorized' and x.expires_at>now()
      and exists(select 1 from unnest(x.authorized_user_ids) actor where x.authorization_snapshot #>> array['members',actor::text,'cash.collect']='true')
  )) then raise exception 'Todos los celulares deben estar vigentes y autorizados para cobrar'; end if;
  select * into existing from public.business_cash_registers where opening_operation_id=p_operation_id;
  if found then
    if existing.business_id=p_business_id and existing.opening_amount_minor_units=p_opening_amount and existing.participating_device_ids=p_participating_device_ids then return existing; end if;
    raise exception 'Identificador de apertura ya usado' using errcode='23505';
  end if;
  insert into public.business_cash_registers(business_id,opening_operation_id,opening_amount_minor_units,participating_device_ids,opened_by)
    values(p_business_id,p_operation_id,p_opening_amount,p_participating_device_ids,p_actor_id) returning * into created;
  update public.test_businesses set configuration_revision=configuration_revision+1 where id=p_business_id;
  return created;
end;
$$;
revoke all on function public.open_business_cash(uuid,uuid,text,uuid,text,text[]) from public, anon;
grant execute on function public.open_business_cash(uuid,uuid,text,uuid,text,text[]) to authenticated;

create function public.create_business_account(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_name text,p_service_mode text,p_linked_from uuid default null)
returns public.business_accounts language plpgsql security definer set search_path = '' as $$
declare current_register public.business_cash_registers; existing public.business_accounts; created public.business_accounts; cash_mode text;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'orders.write') then raise exception 'Permiso para registrar ventas requerido' using errcode='42501'; end if;
  if char_length(trim(p_name)) not between 1 and 120 or p_service_mode not in ('counter','takeout') then raise exception 'Cuenta inválida'; end if;
  select * into existing from public.business_accounts where opening_operation_id=p_operation_id;
  if found then
    if existing.business_id=p_business_id and existing.name=trim(p_name) and existing.service_mode=p_service_mode and existing.linked_from is not distinct from p_linked_from then return existing; end if;
    raise exception 'Identificador de cuenta ya usado' using errcode='23505';
  end if;
  select * into current_register from public.business_cash_registers where business_id=p_business_id and status='open';
  if not found then raise exception 'Abre la caja antes de iniciar una venta'; end if;
  if not current_register.participating_device_ids @> array[p_device_id] then raise exception 'Este celular no participa en la caja'; end if;
  if p_linked_from is not null and not exists(select 1 from public.business_accounts a where a.id=p_linked_from and a.business_id=p_business_id and a.status='paid') then raise exception 'La cuenta original no está pagada'; end if;
  select cash_entry_mode into cash_mode from public.test_businesses where id=p_business_id;
  insert into public.business_accounts(business_id,register_id,opening_operation_id,linked_from,name,service_mode,cash_entry_mode_at_open,created_by)
    values(p_business_id,current_register.id,p_operation_id,p_linked_from,trim(p_name),p_service_mode,cash_mode,p_actor_id) returning * into created;
  return created;
end;
$$;
revoke all on function public.create_business_account(uuid,uuid,text,uuid,text,text,uuid) from public, anon;
grant execute on function public.create_business_account(uuid,uuid,text,uuid,text,text,uuid) to authenticated;

create function public.add_business_account_item(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_account_id uuid,p_product_id uuid,p_quantity integer,p_amount text,p_delivered boolean default true)
returns public.business_account_items language plpgsql security definer set search_path = '' as $$
declare product public.business_products; account public.business_accounts; existing public.business_account_items; total numeric;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'orders.write') then raise exception 'Permiso para registrar ventas requerido' using errcode='42501'; end if;
  select * into existing from public.business_account_items where operation_id=p_operation_id;
  if found then
    if existing.account_id=p_account_id and existing.product_id=p_product_id and existing.quantity is not distinct from p_quantity
      and existing.service_status=(case when p_delivered then 'delivered' else 'pending' end)
      and ((existing.sale_mode='amount' and existing.line_total_minor_units=p_amount) or (existing.sale_mode='quantity' and p_amount is null)) then return existing; end if;
    raise exception 'Identificador de producto ya usado' using errcode='23505';
  end if;
  select * into account from public.business_accounts where id=p_account_id and business_id=p_business_id and status='open' for update;
  if not found then raise exception 'Cuenta abierta no encontrada'; end if;
  select * into product from public.business_products where id=p_product_id and business_id=p_business_id and active;
  if not found then raise exception 'Producto activo no encontrado'; end if;
  if product.sale_mode='quantity' then
    if p_quantity is null or p_quantity not between 1 and 100000 or p_amount is not null then raise exception 'Cantidad inválida'; end if;
    total := product.price_minor_units::numeric*p_quantity;
  else
    if p_quantity is not null or p_amount is null or p_amount !~ '^(0|[1-9][0-9]*)$' or char_length(p_amount)>30 or p_amount::numeric<=0 then raise exception 'Importe de venta inválido'; end if;
    total := p_amount::numeric;
  end if;
  if total>999999999999999999999999999999 then raise exception 'Importe supera el máximo'; end if;
  insert into public.business_account_items(business_id,account_id,operation_id,product_id,product_name,sale_mode,quantity,unit_price_minor_units,line_total_minor_units,service_status,created_by)
    values(p_business_id,p_account_id,p_operation_id,p_product_id,product.name,product.sale_mode,p_quantity,product.price_minor_units,total::text,case when p_delivered then 'delivered' else 'pending' end,p_actor_id)
    returning * into existing;
  return existing;
end;
$$;
revoke all on function public.add_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer,text,boolean) from public, anon;
grant execute on function public.add_business_account_item(uuid,uuid,text,uuid,uuid,uuid,integer,text,boolean) to authenticated;

create function public.mark_business_item_delivered(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_item_id uuid)
returns public.business_account_items language plpgsql security definer set search_path = '' as $$
declare item public.business_account_items; account_status text;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'orders.write') then raise exception 'Permiso para entregar productos requerido' using errcode='42501'; end if;
  select * into item from public.business_account_items where id=p_item_id and business_id=p_business_id for update;
  if not found then raise exception 'Producto no encontrado' using errcode='P0002'; end if;
  if item.delivery_operation_id=p_operation_id then return item; end if;
  if item.service_status<>'pending' then raise exception 'El producto ya está entregado'; end if;
  update public.business_account_items set service_status='delivered',delivery_operation_id=p_operation_id,delivered_at=now()
    where id=p_item_id returning * into item;
  select status into account_status from public.business_accounts where id=item.account_id;
  if account_status='paid' and not exists(select 1 from public.business_account_items where account_id=item.account_id and service_status='pending') then
    update public.business_accounts set service_status='completed' where id=item.account_id;
  end if;
  return item;
end;
$$;
revoke all on function public.mark_business_item_delivered(uuid,uuid,text,uuid,uuid) from public, anon;
grant execute on function public.mark_business_item_delivered(uuid,uuid,text,uuid,uuid) to authenticated;

create function public.pay_business_account(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_account_id uuid,p_received text)
returns public.business_account_payments language plpgsql security definer set search_path = '' as $$
declare account public.business_accounts; current_register public.business_cash_registers; existing public.business_account_payments; total numeric; change numeric; created public.business_account_payments;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.collect') then raise exception 'Permiso para cobrar requerido' using errcode='42501'; end if;
  if p_received !~ '^(0|[1-9][0-9]*)$' or char_length(p_received)>30 then raise exception 'Efectivo recibido inválido'; end if;
  select * into existing from public.business_account_payments where operation_id=p_operation_id;
  if found then
    if existing.business_id=p_business_id and existing.account_id=p_account_id and existing.received_minor_units=p_received then return existing; end if;
    raise exception 'Identificador de cobro ya usado' using errcode='23505';
  end if;
  select * into account from public.business_accounts where id=p_account_id and business_id=p_business_id and status='open' for update;
  if not found then raise exception 'La cuenta ya está cerrada o no existe'; end if;
  select * into current_register from public.business_cash_registers where id=account.register_id and status='open' for update;
  if not found then raise exception 'La caja de esta venta no está abierta'; end if;
  if not current_register.participating_device_ids @> array[p_device_id] then raise exception 'Este celular no participa en la caja'; end if;
  select coalesce(sum(line_total_minor_units::numeric),0) into total from public.business_account_items where account_id=p_account_id;
  if total<=0 then raise exception 'La cuenta no tiene productos'; end if;
  if account.cash_entry_mode_at_open='exact' and p_received::numeric<>total then raise exception 'Este negocio cobra con efectivo exacto'; end if;
  if p_received::numeric<total then raise exception 'El efectivo recibido no cubre el total'; end if;
  change := p_received::numeric-total;
  insert into public.business_account_payments(business_id,account_id,register_id,operation_id,total_minor_units,received_minor_units,change_minor_units,created_by)
    values(p_business_id,p_account_id,current_register.id,p_operation_id,total::text,p_received,change::text,p_actor_id) returning * into created;
  update public.business_accounts set status='paid',paid_at=now(),service_status=case when exists(select 1 from public.business_account_items where account_id=p_account_id and service_status='pending') then 'pending' else 'completed' end where id=p_account_id;
  update public.test_businesses set first_amount_at=coalesce(first_amount_at,now()) where id=p_business_id;
  return created;
end;
$$;
revoke all on function public.pay_business_account(uuid,uuid,text,uuid,uuid,text) from public, anon;
grant execute on function public.pay_business_account(uuid,uuid,text,uuid,uuid,text) to authenticated;

create function public.cancel_empty_business_account(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_account_id uuid,p_reason text)
returns public.business_accounts language plpgsql security definer set search_path = '' as $$
declare account public.business_accounts;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'orders.write') then raise exception 'Permiso para cancelar cuenta requerido' using errcode='42501'; end if;
  if char_length(trim(p_reason)) not between 1 and 500 then raise exception 'Indica el motivo de cancelación'; end if;
  select * into account from public.business_accounts where id=p_account_id and business_id=p_business_id for update;
  if not found then raise exception 'La cuenta no existe' using errcode='P0002'; end if;
  if account.cancellation_operation_id=p_operation_id and account.cancellation_reason=trim(p_reason) then return account; end if;
  if account.status<>'open' or exists(select 1 from public.business_account_items where account_id=p_account_id) or exists(select 1 from public.business_account_payments where account_id=p_account_id) then
    raise exception 'Solo se puede cancelar sin cobro una cuenta sin productos';
  end if;
  update public.business_accounts set status='cancelled',cancellation_operation_id=p_operation_id,cancellation_reason=trim(p_reason)
    where id=p_account_id returning * into account;
  return account;
end;
$$;
revoke all on function public.cancel_empty_business_account(uuid,uuid,text,uuid,uuid,text) from public, anon;
grant execute on function public.cancel_empty_business_account(uuid,uuid,text,uuid,uuid,text) to authenticated;

create function public.list_business_accounts(p_business_id uuid)
returns setof public.business_accounts language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.business_members m where m.business_id=p_business_id and m.user_id=auth.uid()) then raise exception 'Membresía requerida' using errcode='42501'; end if;
  return query select * from public.business_accounts where business_id=p_business_id and status='open' order by created_at;
end;
$$;
revoke all on function public.list_business_accounts(uuid) from public, anon;
grant execute on function public.list_business_accounts(uuid) to authenticated;

create function public.list_business_paid_accounts(p_business_id uuid)
returns table(id uuid,name text,paid_at timestamptz) language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.business_members m where m.business_id=p_business_id and m.user_id=auth.uid()) then raise exception 'Membresía requerida' using errcode='42501'; end if;
  return query select a.id,a.name,a.paid_at from public.business_accounts a where a.business_id=p_business_id and a.status='paid' order by a.paid_at desc limit 50;
end;
$$;
revoke all on function public.list_business_paid_accounts(uuid) from public, anon;
grant execute on function public.list_business_paid_accounts(uuid) to authenticated;

create function public.get_business_receipt(p_account_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  select jsonb_build_object('business',jsonb_build_object('id',b.id,'name',b.name,'currency',b.currency,'locale',b.locale),
    'account',to_jsonb(a),'items',coalesce((select jsonb_agg(to_jsonb(i) order by i.created_at) from public.business_account_items i where i.account_id=a.id),'[]'::jsonb),
    'payment',to_jsonb(p),'issuer',u.email,'paidAt',p.created_at,'reissuedAt',now()) into result
  from public.business_accounts a join public.test_businesses b on b.id=a.business_id
    join public.business_account_payments p on p.account_id=a.id join auth.users u on u.id=p.created_by
  where a.id=p_account_id and exists(select 1 from public.business_members m where m.business_id=a.business_id and m.user_id=auth.uid());
  if result is null then raise exception 'Recibo no encontrado' using errcode='P0002'; end if;
  return result;
end;
$$;
revoke all on function public.get_business_receipt(uuid) from public, anon;
grant execute on function public.get_business_receipt(uuid) to authenticated;

create or replace function public.build_business_device_snapshot(p_business_id uuid,p_user_ids uuid[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'business',to_jsonb(b)-'created_by'-'first_amount_at',
    'openCash',(select to_jsonb(c) from public.business_cash_registers c where c.business_id=b.id and c.status='open'),
    'members',coalesce((select jsonb_object_agg(m.user_id::text,m.permissions) from public.business_members m where m.business_id=b.id and m.user_id=any(p_user_ids)),'{}'::jsonb),
    'catalog',coalesce((select jsonb_agg(to_jsonb(p)-'created_at'-'updated_at') from public.business_products p where p.business_id=b.id and p.active),'[]'::jsonb),
    'openAccounts',coalesce((select jsonb_agg(to_jsonb(a)||jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(i) order by i.created_at) from public.business_account_items i where i.account_id=a.id),'[]'::jsonb)) order by a.created_at) from public.business_accounts a where a.business_id=b.id and a.status='open'),'[]'::jsonb),
    'resources',jsonb_build_object('scope','business','accounts','all-open')
  ) from public.test_businesses b where b.id=p_business_id;
$$;
revoke all on function public.build_business_device_snapshot(uuid,uuid[]) from public, anon, authenticated;

create function public.get_open_business_cash(p_business_id uuid)
returns setof public.business_cash_registers language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.business_members m where m.business_id=p_business_id and m.user_id=auth.uid()) then raise exception 'Membresía requerida' using errcode='42501'; end if;
  return query select * from public.business_cash_registers where business_id=p_business_id and status='open';
end;
$$;
revoke all on function public.get_open_business_cash(uuid) from public, anon;
grant execute on function public.get_open_business_cash(uuid) to authenticated;

create function public.list_business_account_items(p_account_id uuid)
returns setof public.business_account_items language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.business_accounts a join public.business_members m on m.business_id=a.business_id where a.id=p_account_id and m.user_id=auth.uid()) then raise exception 'Membresía requerida' using errcode='42501'; end if;
  return query select * from public.business_account_items where account_id=p_account_id order by created_at;
end;
$$;
revoke all on function public.list_business_account_items(uuid) from public, anon;
grant execute on function public.list_business_account_items(uuid) to authenticated;
