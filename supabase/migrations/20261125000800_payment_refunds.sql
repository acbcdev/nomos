alter table public.test_businesses
  add column refund_mode text not null default 'disabled' check(refund_mode in ('disabled','total_only','total_and_items'));

create table public.business_account_refunds (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  payment_id uuid not null references public.business_account_payments(id),
  register_id uuid not null references public.business_cash_registers(id),
  operation_id uuid not null unique,
  requested_item_id uuid references public.business_account_items(id),
  requested_quantity integer,
  amount_minor_units text not null check(amount_minor_units ~ '^(0|[1-9][0-9]*)$' and char_length(amount_minor_units)<=30),
  reason text not null check(char_length(trim(reason)) between 1 and 500),
  created_by uuid not null references auth.users(id),
  device_id text not null,
  recorded_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table public.business_account_refund_items (
  refund_id uuid not null references public.business_account_refunds(id),
  account_item_id uuid not null references public.business_account_items(id),
  quantity integer,
  amount_minor_units text not null check(amount_minor_units ~ '^(0|[1-9][0-9]*)$' and char_length(amount_minor_units)<=30),
  primary key(refund_id,account_item_id),
  check(quantity is null or quantity>0)
);
alter table public.business_account_refunds enable row level security;
alter table public.business_account_refund_items enable row level security;
revoke all on public.business_account_refunds,public.business_account_refund_items from public,anon,authenticated;

create table public.business_payment_corrections (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  payment_id uuid not null references public.business_account_payments(id),
  operation_id uuid not null unique,
  received_minor_units text not null check(received_minor_units ~ '^(0|[1-9][0-9]*)$' and char_length(received_minor_units)<=30),
  reason text not null check(char_length(trim(reason)) between 1 and 500),
  created_by uuid not null references auth.users(id),
  device_id text not null,
  recorded_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.business_payment_corrections enable row level security;
revoke all on public.business_payment_corrections from public,anon,authenticated;

create table public.business_account_item_cancellations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  item_id uuid not null unique references public.business_account_items(id),
  refund_id uuid not null references public.business_account_refunds(id),
  operation_id uuid not null unique,
  reason text not null check(char_length(trim(reason)) between 1 and 500),
  created_by uuid not null references auth.users(id),
  device_id text not null,
  recorded_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.business_account_item_cancellations enable row level security;
revoke all on public.business_account_item_cancellations from public,anon,authenticated;

create function public.update_business_refund_mode(p_business_id uuid,p_mode text)
returns void language plpgsql security definer set search_path = '' as $$
declare current_mode text;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if p_mode not in ('disabled','total_only','total_and_items') then raise exception 'Configuración de reembolsos inválida'; end if;
  select refund_mode into current_mode from public.test_businesses where id=p_business_id;
  if not found then raise exception 'Negocio no encontrado' using errcode='P0002'; end if;
  if current_mode=p_mode then return; end if;
  if exists(select 1 from public.business_devices d join public.test_businesses b on b.id=d.business_id
    where d.business_id=p_business_id and ((d.status='authorized' and d.synced_revision<b.configuration_revision)
      or (d.status='revoked' and d.acknowledged_at is null))) then
    raise exception 'Cambio pendiente: sincroniza o excluye los celulares preparados' using errcode='55000';
  end if;
  update public.test_businesses set refund_mode=p_mode,configuration_revision=configuration_revision+1 where id=p_business_id;
end;
$$;
revoke all on function public.update_business_refund_mode(uuid,text) from public,anon;
grant execute on function public.update_business_refund_mode(uuid,text) to authenticated;

create function public.create_business_refund(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_payment_id uuid,p_item_id uuid,p_quantity integer,p_reason text,p_recorded_at timestamptz default now())
returns public.business_account_refunds language plpgsql security definer set search_path = '' as $$
declare business_mode text; payment public.business_account_payments; item public.business_account_items; register public.business_cash_registers; prior_amount numeric; prior_quantity integer; refund_amount numeric; created public.business_account_refunds; line record;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.collect') then raise exception 'Permiso para reembolsar requerido' using errcode='42501'; end if;
  if char_length(trim(p_reason)) not between 1 and 500 then raise exception 'Indica el motivo del reembolso'; end if;
  select * into created from public.business_account_refunds where operation_id=p_operation_id;
  if found then
    if created.business_id=p_business_id and created.payment_id=p_payment_id and created.requested_item_id is not distinct from p_item_id and created.requested_quantity is not distinct from p_quantity and created.reason=trim(p_reason) and created.recorded_at=p_recorded_at and created.device_id=p_device_id then return created; end if;
    raise exception 'Identificador de reembolso ya usado' using errcode='23505';
  end if;
  select refund_mode into business_mode from public.test_businesses where id=p_business_id;
  if business_mode='disabled' then raise exception 'Los reembolsos están deshabilitados para este negocio'; end if;
  select * into payment from public.business_account_payments where id=p_payment_id and business_id=p_business_id;
  if not found then raise exception 'Cobro original no encontrado' using errcode='P0002'; end if;
  select * into register from public.business_cash_registers where business_id=p_business_id and status='open' for update;
  if not found then raise exception 'Abre la caja actual para devolver efectivo'; end if;
  select coalesce(sum(amount_minor_units::numeric),0) into prior_amount from public.business_account_refunds where payment_id=p_payment_id;
  if prior_amount>=payment.total_minor_units::numeric then raise exception 'El cobro ya fue reembolsado por completo'; end if;
  if p_item_id is null then
    if p_quantity is not null then raise exception 'Cantidad inesperada para un reembolso total'; end if;
    select payment.total_minor_units::numeric-prior_amount into refund_amount;
  else
    if business_mode<>'total_and_items' then raise exception 'La configuración solo permite reembolsar el total completo'; end if;
    select * into item from public.business_account_items where id=p_item_id and account_id=(select account_id from public.business_account_payments where id=p_payment_id) for update;
    if not found then raise exception 'Producto del cobro no encontrado' using errcode='P0002'; end if;
    if item.sale_mode='amount' then
      if p_quantity is not null then raise exception 'La línea por importe se reembolsa completa, sin unidades'; end if;
      if exists(select 1 from public.business_account_refund_items where account_item_id=item.id) then raise exception 'La línea por importe ya fue reembolsada'; end if;
      refund_amount:=item.line_total_minor_units::numeric;
    else
      if p_quantity is null or p_quantity<1 then raise exception 'Indica una cantidad válida'; end if;
      select coalesce(sum(quantity),0) into prior_quantity from public.business_account_refund_items where account_item_id=item.id;
      if prior_quantity+p_quantity>item.quantity then raise exception 'La cantidad supera lo cobrado menos devoluciones anteriores'; end if;
      refund_amount:=item.unit_price_minor_units::numeric*p_quantity;
    end if;
  end if;
  if refund_amount<=0 or refund_amount>payment.total_minor_units::numeric-prior_amount then raise exception 'El reembolso supera el saldo cobrado disponible'; end if;
  insert into public.business_account_refunds(business_id,payment_id,register_id,operation_id,requested_item_id,requested_quantity,amount_minor_units,reason,created_by,device_id,recorded_at)
    values(p_business_id,p_payment_id,register.id,p_operation_id,p_item_id,p_quantity,refund_amount::text,trim(p_reason),p_actor_id,p_device_id,p_recorded_at) returning * into created;
  if p_item_id is null then
    for line in select i.*,coalesce((select sum(ri.quantity) from public.business_account_refund_items ri where ri.account_item_id=i.id),0) as refunded_quantity,
      exists(select 1 from public.business_account_refund_items ri where ri.account_item_id=i.id and ri.quantity is null) as amount_refunded
      from public.business_account_items i where i.account_id=payment.account_id
    loop
      if line.sale_mode='amount' then
        if not line.amount_refunded then insert into public.business_account_refund_items(refund_id,account_item_id,quantity,amount_minor_units) values(created.id,line.id,null,line.line_total_minor_units); end if;
      else
        prior_quantity:=line.quantity-line.refunded_quantity;
        if prior_quantity>0 then insert into public.business_account_refund_items(refund_id,account_item_id,quantity,amount_minor_units) values(created.id,line.id,prior_quantity,(line.unit_price_minor_units::numeric*prior_quantity)::text); end if;
      end if;
    end loop;
  else
    insert into public.business_account_refund_items(refund_id,account_item_id,quantity,amount_minor_units) values(created.id,item.id,p_quantity,refund_amount::text);
  end if;
  return created;
end;
$$;
revoke all on function public.create_business_refund(uuid,uuid,text,uuid,uuid,uuid,integer,text,timestamptz) from public,anon;
grant execute on function public.create_business_refund(uuid,uuid,text,uuid,uuid,uuid,integer,text,timestamptz) to authenticated;

create function public.correct_business_payment(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_payment_id uuid,p_received text,p_reason text,p_recorded_at timestamptz default now())
returns public.business_payment_corrections language plpgsql security definer set search_path = '' as $$
declare payment public.business_account_payments; correction public.business_payment_corrections;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.collect') then raise exception 'Permiso para corregir cobros requerido' using errcode='42501'; end if;
  if p_received !~ '^(0|[1-9][0-9]*)$' or char_length(p_received)>30 or char_length(trim(p_reason)) not between 1 and 500 then raise exception 'Corrección de cobro inválida'; end if;
  select * into payment from public.business_account_payments where id=p_payment_id and business_id=p_business_id;
  if not found then raise exception 'Cobro original no encontrado' using errcode='P0002'; end if;
  if p_received::numeric<payment.total_minor_units::numeric then raise exception 'El efectivo corregido no cubre el total cobrado'; end if;
  select * into correction from public.business_payment_corrections where operation_id=p_operation_id;
  if found then
    if correction.business_id=p_business_id and correction.payment_id=p_payment_id and correction.received_minor_units=p_received and correction.reason=trim(p_reason) and correction.recorded_at=p_recorded_at and correction.device_id=p_device_id then return correction; end if;
    raise exception 'Identificador de corrección ya usado' using errcode='23505';
  end if;
  insert into public.business_payment_corrections(business_id,payment_id,operation_id,received_minor_units,reason,created_by,device_id,recorded_at)
    values(p_business_id,p_payment_id,p_operation_id,p_received,trim(p_reason),p_actor_id,p_device_id,p_recorded_at) returning * into correction;
  return correction;
end;
$$;
revoke all on function public.correct_business_payment(uuid,uuid,text,uuid,uuid,text,text,timestamptz) from public,anon;
grant execute on function public.correct_business_payment(uuid,uuid,text,uuid,uuid,text,text,timestamptz) to authenticated;

create or replace function public.get_business_receipt(p_account_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  select jsonb_build_object('business',jsonb_build_object('id',b.id,'name',b.name,'currency',b.currency,'locale',b.locale),
    'account',to_jsonb(a),'items',coalesce((select jsonb_agg(to_jsonb(i) order by i.created_at) from public.business_account_items i where i.account_id=a.id),'[]'::jsonb),
    'payment',to_jsonb(p),'issuer',u.email,'paidAt',p.created_at,'reissuedAt',now(),
    'refunds',coalesce((select jsonb_agg(to_jsonb(r)||jsonb_build_object('actor',u.email,'permission','cash.collect',
        'needs_review',(select count(distinct conflict.device_id)>1 from public.business_account_refunds conflict where conflict.payment_id=r.payment_id)) order by r.created_at)
      from public.business_account_refunds r join auth.users u on u.id=r.created_by where r.payment_id=p.id),'[]'::jsonb),
    'corrections',coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object('actor',u.email,'permission','cash.collect') order by c.created_at)
      from public.business_payment_corrections c join auth.users u on u.id=c.created_by where c.payment_id=p.id),'[]'::jsonb),
    'refundItems',coalesce((select jsonb_agg(jsonb_build_object('refund_id',ri.refund_id,'item_id',ri.account_item_id,'quantity',ri.quantity,'amount_minor_units',ri.amount_minor_units) order by r.created_at)
      from public.business_account_refund_items ri join public.business_account_refunds r on r.id=ri.refund_id where r.payment_id=p.id),'[]'::jsonb),
    'cancellations',coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object('actor',u.email,'permission','cash.collect') order by c.created_at)
      from public.business_account_item_cancellations c join auth.users u on u.id=c.created_by
      where c.business_id=a.business_id and c.item_id in (select i.id from public.business_account_items i where i.account_id=a.id)),'[]'::jsonb)) into result
  from public.business_accounts a join public.test_businesses b on b.id=a.business_id
    join public.business_account_payments p on p.account_id=a.id join auth.users u on u.id=p.created_by
  where a.id=p_account_id and exists(select 1 from public.business_members m where m.business_id=a.business_id and m.user_id=auth.uid());
  if result is null then raise exception 'Recibo no encontrado' using errcode='P0002'; end if;
  return result;
end;
$$;

create function public.cancel_paid_business_item(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_item_id uuid,p_reason text,p_recorded_at timestamptz default now())
returns public.business_account_item_cancellations language plpgsql security definer set search_path = '' as $$
declare item public.business_account_items; account public.business_accounts; business_mode text; paid_amount numeric; refund public.business_account_refunds; existing public.business_account_item_cancellations; created public.business_account_item_cancellations;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'cash.collect') then raise exception 'Permiso para cancelar productos cobrados requerido' using errcode='42501'; end if;
  if char_length(trim(p_reason)) not between 1 and 500 then raise exception 'Indica el motivo de cancelación'; end if;
  select * into item from public.business_account_items where id=p_item_id and business_id=p_business_id for update;
  if not found then raise exception 'Producto de la venta no encontrado' using errcode='P0002'; end if;
  select * into existing from public.business_account_item_cancellations where operation_id=p_operation_id;
  if found then
    if existing.item_id=p_item_id and existing.business_id=p_business_id and existing.reason=trim(p_reason) and existing.recorded_at=p_recorded_at and existing.device_id=p_device_id then return existing; end if;
    raise exception 'Identificador de cancelación ya usado' using errcode='23505';
  end if;
  select * into account from public.business_accounts where id=item.account_id and status='paid';
  if not found then raise exception 'Solo se pueden cancelar productos cobrados'; end if;
  select refund_mode into business_mode from public.test_businesses where id=p_business_id;
  if business_mode='disabled' then raise exception 'La configuración deshabilita reembolsos; habilítalos antes de cancelar este producto'; end if;
  select coalesce(sum(ri.amount_minor_units::numeric),0) into paid_amount from public.business_account_refund_items ri
    join public.business_account_refunds r on r.id=ri.refund_id join public.business_account_payments p on p.id=r.payment_id
    where p.account_id=item.account_id and ri.account_item_id=item.id;
  if paid_amount<>item.line_total_minor_units::numeric then raise exception 'Reembolsa el producto según la configuración antes de cancelarlo'; end if;
  select r.* into refund from public.business_account_refunds r join public.business_account_refund_items ri on ri.refund_id=r.id
    where r.business_id=p_business_id and ri.account_item_id=item.id order by r.created_at desc limit 1;
  insert into public.business_account_item_cancellations(business_id,item_id,refund_id,operation_id,reason,created_by,device_id,recorded_at)
    values(p_business_id,item.id,refund.id,p_operation_id,trim(p_reason),p_actor_id,p_device_id,p_recorded_at) returning * into created;
  if not exists(select 1 from public.business_account_items i where i.account_id=account.id and i.service_status='pending'
    and not exists(select 1 from public.business_account_item_cancellations c where c.item_id=i.id)) then
    update public.business_accounts set service_status='completed' where id=account.id;
  end if;
  return created;
end;
$$;
revoke all on function public.cancel_paid_business_item(uuid,uuid,text,uuid,uuid,text,timestamptz) from public,anon;
grant execute on function public.cancel_paid_business_item(uuid,uuid,text,uuid,uuid,text,timestamptz) to authenticated;

create or replace function public.mark_business_item_delivered(p_operation_id uuid,p_business_id uuid,p_device_id text,p_actor_id uuid,p_item_id uuid)
returns public.business_account_items language plpgsql security definer set search_path = '' as $$
declare item public.business_account_items; account public.business_accounts;
begin
  if not public.device_actor_has_permission(p_business_id,p_device_id,p_actor_id,'orders.write') then raise exception 'Permiso para entregar productos requerido' using errcode='42501'; end if;
  select * into item from public.business_account_items where id=p_item_id and business_id=p_business_id for update;
  if not found then raise exception 'Producto no encontrado' using errcode='P0002'; end if;
  if item.delivery_operation_id=p_operation_id then return item; end if;
  if item.service_status<>'pending' then raise exception 'El producto ya está entregado'; end if;
  if exists(select 1 from public.business_account_item_cancellations where item_id=item.id) then raise exception 'El producto ya está cancelado'; end if;
  select * into account from public.business_accounts where id=item.account_id;
  if account.payment_timing_at_open='before_service' and account.status<>'paid' then raise exception 'Cobra la cuenta antes de entregar los productos'; end if;
  update public.business_account_items set service_status='delivered',delivery_operation_id=p_operation_id,delivered_at=now() where id=p_item_id returning * into item;
  if account.status='paid' and not exists(select 1 from public.business_account_items i where i.account_id=account.id and i.service_status='pending'
    and not exists(select 1 from public.business_account_item_cancellations c where c.item_id=i.id)) then
    update public.business_accounts set service_status='completed' where id=account.id;
  end if;
  return item;
end;
$$;
