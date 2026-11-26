alter table public.test_businesses
  add column counter_payment_timing text not null default 'after_service' check(counter_payment_timing in ('before_service','after_service')),
  add column takeout_payment_timing text not null default 'after_service' check(takeout_payment_timing in ('before_service','after_service'));

alter table public.business_accounts
  add column payment_timing_at_open text not null default 'after_service' check(payment_timing_at_open in ('before_service','after_service'));

create or replace function public.update_business_payment_timing(p_business_id uuid,p_service_mode text,p_timing text)
returns void language plpgsql security definer set search_path = '' as $$
declare current_timing text;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if p_service_mode not in ('counter','takeout') or p_timing not in ('before_service','after_service') then raise exception 'Momento de cobro inválido'; end if;
  if p_service_mode='counter' then
    select counter_payment_timing into current_timing from public.test_businesses where id=p_business_id;
  else
    select takeout_payment_timing into current_timing from public.test_businesses where id=p_business_id;
  end if;
  if not found then raise exception 'Negocio no encontrado' using errcode='P0002'; end if;
  if current_timing=p_timing then return; end if;
  if exists(select 1 from public.business_devices d join public.test_businesses b on b.id=d.business_id
    where d.business_id=p_business_id and ((d.status='authorized' and d.synced_revision<b.configuration_revision)
      or (d.status='revoked' and d.acknowledged_at is null))) then
    raise exception 'Cambio pendiente: sincroniza o excluye los celulares preparados' using errcode='55000';
  end if;
  if p_service_mode='counter' then update public.test_businesses set counter_payment_timing=p_timing,configuration_revision=configuration_revision+1 where id=p_business_id;
  else update public.test_businesses set takeout_payment_timing=p_timing,configuration_revision=configuration_revision+1 where id=p_business_id;
  end if;
end;
$$;
revoke all on function public.update_business_payment_timing(uuid,text,text) from public, anon;
grant execute on function public.update_business_payment_timing(uuid,text,text) to authenticated;

create or replace function public.create_business_account(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_name text,p_service_mode text,p_linked_from uuid default null)
returns public.business_accounts language plpgsql security definer set search_path = '' as $$
declare current_register public.business_cash_registers; existing public.business_accounts; created public.business_accounts; cash_mode text; payment_timing text;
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
  select cash_entry_mode,case when p_service_mode='counter' then counter_payment_timing else takeout_payment_timing end into cash_mode,payment_timing from public.test_businesses where id=p_business_id;
  insert into public.business_accounts(business_id,register_id,opening_operation_id,linked_from,name,service_mode,cash_entry_mode_at_open,payment_timing_at_open,created_by)
    values(p_business_id,current_register.id,p_operation_id,p_linked_from,trim(p_name),p_service_mode,cash_mode,payment_timing,p_actor_id) returning * into created;
  return created;
end;
$$;

create or replace function public.mark_business_item_delivered(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_item_id uuid)
returns public.business_account_items language plpgsql security definer set search_path = '' as $$
declare item public.business_account_items; account public.business_accounts;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'orders.write') then raise exception 'Permiso para entregar productos requerido' using errcode='42501'; end if;
  select * into item from public.business_account_items where id=p_item_id and business_id=p_business_id for update;
  if not found then raise exception 'Producto no encontrado' using errcode='P0002'; end if;
  if item.delivery_operation_id=p_operation_id then return item; end if;
  if item.service_status<>'pending' then raise exception 'El producto ya está entregado'; end if;
  select * into account from public.business_accounts where id=item.account_id;
  if account.payment_timing_at_open='before_service' and account.status<>'paid' then raise exception 'Cobra la cuenta antes de entregar los productos'; end if;
  update public.business_account_items set service_status='delivered',delivery_operation_id=p_operation_id,delivered_at=now() where id=p_item_id returning * into item;
  if account.status='paid' and not exists(select 1 from public.business_account_items where account_id=item.account_id and service_status='pending') then
    update public.business_accounts set service_status='completed' where id=item.account_id;
  end if;
  return item;
end;
$$;

create or replace function public.add_business_account_item(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_account_id uuid,p_product_id uuid,p_quantity integer,p_amount text,p_delivered boolean default true)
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
  if p_delivered and account.payment_timing_at_open='before_service' then raise exception 'Cobra la cuenta antes de entregar los productos'; end if;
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
    values(p_business_id,p_account_id,p_operation_id,product.id,product.name,product.sale_mode,p_quantity,product.price_minor_units,total::text,case when p_delivered then 'delivered' else 'pending' end,p_actor_id) returning * into existing;
  return existing;
end;
$$;

create or replace function public.list_business_accounts(p_business_id uuid)
returns setof public.business_accounts language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.business_members m where m.business_id=p_business_id and m.user_id=auth.uid()) then raise exception 'Membresía requerida' using errcode='42501'; end if;
  return query select a.* from public.business_accounts a where a.business_id=p_business_id and (a.status='open' or (a.status='paid' and a.service_status='pending')) order by a.created_at;
end;
$$;

create or replace function public.pay_business_account(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_account_id uuid,p_received text)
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
  if account.payment_timing_at_open='after_service' and exists(select 1 from public.business_account_items where account_id=p_account_id and service_status='pending') then raise exception 'Entrega todos los productos antes de cobrar'; end if;
  change := p_received::numeric-total;
  insert into public.business_account_payments(business_id,account_id,register_id,operation_id,total_minor_units,received_minor_units,change_minor_units,created_by)
    values(p_business_id,p_account_id,current_register.id,p_operation_id,total::text,p_received,change::text,p_actor_id) returning * into created;
  update public.business_accounts set status='paid',paid_at=now(),service_status=case when exists(select 1 from public.business_account_items where account_id=p_account_id and service_status='pending') then 'pending' else 'completed' end where id=p_account_id;
  update public.test_businesses set first_amount_at=coalesce(first_amount_at,now()) where id=p_business_id;
  return created;
end;
$$;
