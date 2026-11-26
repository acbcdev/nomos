create table public.business_unverified_operations (
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  operation_id uuid not null,
  device_id text not null,
  actor_id uuid not null references auth.users(id),
  source text not null check(source in ('account','item','payment','delivery','cancel','refund','correction','cancel_item','cash_movement')),
  payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=65536),
  recorded_at timestamptz not null,
  received_at timestamptz not null default now(),
  status text not null default 'pending' check(status in ('pending','accepted','corrected','rejected','applied')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  review_reason text,
  primary key(business_id,operation_id)
);
alter table public.business_unverified_operations enable row level security;
revoke all on public.business_unverified_operations from public,anon,authenticated;

create table public.business_unverified_operation_history (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  operation_id uuid not null,
  source text not null,
  decision text not null check(decision in ('accepted','corrected','rejected','applied')),
  reason text not null check(char_length(trim(reason)) between 1 and 500),
  reviewed_by uuid not null references auth.users(id),
  permission text not null check(permission in ('operations.review','orders.write','cash.collect')),
  reviewed_at timestamptz not null default now()
);
alter table public.business_unverified_operation_history enable row level security;
revoke all on public.business_unverified_operation_history from public,anon,authenticated;

create function public.get_business_device_authorization_id(p_business_id uuid,p_device_id text)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare authorization_id uuid;
begin
  if not exists(select 1 from public.business_members where business_id=p_business_id and user_id=auth.uid()) then raise exception 'Membresía requerida' using errcode='42501'; end if;
  select id into authorization_id from public.business_devices where business_id=p_business_id and device_id=p_device_id order by prepared_at desc limit 1;
  if authorization_id is null then raise exception 'Este celular no tiene autorización para el negocio' using errcode='42501'; end if;
  return authorization_id;
end;
$$;
revoke all on function public.get_business_device_authorization_id(uuid,text) from public,anon;
grant execute on function public.get_business_device_authorization_id(uuid,text) to authenticated;

create function public.submit_business_operation_for_review(
  p_business_id uuid,p_operation_id uuid,p_device_id text,p_actor_id uuid,p_source text,p_payload jsonb,p_recorded_at timestamptz,p_authorization_id uuid default null
) returns table(review_required boolean,status text,approved_payload jsonb)
language plpgsql security definer set search_path = '' as $$
declare original_device public.business_devices; required_permission text; existing public.business_unverified_operations; review_required boolean;
  historically_valid boolean;
begin
  if auth.uid() is null or not exists(select 1 from public.business_members m where m.business_id=p_business_id and m.user_id=auth.uid()) then
    raise exception 'Membresía requerida' using errcode='42501';
  end if;
  if p_source not in ('account','item','payment','delivery','cancel','refund','correction','cancel_item','cash_movement')
    or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>65536 then raise exception 'Operación no verificable inválida'; end if;
  required_permission:=case when p_source in ('account','item','delivery','cancel') then 'orders.write' else 'cash.collect' end;
  if p_authorization_id is null then
    select * into original_device from public.business_devices d where d.business_id=p_business_id and d.device_id=p_device_id order by d.prepared_at desc limit 1;
  else
    select * into original_device from public.business_devices d where d.id=p_authorization_id and d.business_id=p_business_id and d.device_id=p_device_id;
  end if;
  if not found or not (p_actor_id=any(original_device.authorized_user_ids))
    or not (auth.uid()=any(original_device.authorized_user_ids || array[original_device.prepared_by]))
    or original_device.authorization_snapshot #>> array['members',p_actor_id::text,required_permission]<>'true' then
    raise exception 'La operación no pertenece a un permiso preparado válido' using errcode='42501';
  end if;
  review_required:=p_recorded_at>original_device.expires_at or p_recorded_at>now()+interval '5 minutes'
    or (original_device.revoked_at is not null and p_recorded_at>=original_device.revoked_at);
  historically_valid:=(original_device.status in ('revoked','lost') or original_device.expires_at<=now())
    and p_recorded_at<=original_device.expires_at
    and (original_device.revoked_at is null or p_recorded_at<original_device.revoked_at)
    and p_recorded_at<=now()+interval '5 minutes';
  if historically_valid then
    select * into existing from public.business_unverified_operations where business_id=p_business_id and operation_id=p_operation_id for update;
    if found then
      if existing.device_id=p_device_id and existing.actor_id=p_actor_id and existing.source=p_source and existing.payload=p_payload and existing.recorded_at=p_recorded_at then
        return query select true,existing.status,existing.payload; return;
      end if;
      raise exception 'Identificador de operación no verificable ya usado' using errcode='23505';
    end if;
    insert into public.business_unverified_operations(business_id,operation_id,device_id,actor_id,source,payload,recorded_at,status,reviewed_by,reviewed_at,review_reason)
      values(p_business_id,p_operation_id,p_device_id,p_actor_id,p_source,p_payload,p_recorded_at,'accepted',auth.uid(),now(),'Registrada dentro de la vigencia del celular; requiere reconectarse para aplicarla');
    insert into public.business_unverified_operation_history(business_id,operation_id,source,decision,reason,reviewed_by,permission)
      values(p_business_id,p_operation_id,p_source,'accepted','Registrada dentro de la vigencia del celular; requiere reconectarse para aplicarla',auth.uid(),required_permission);
    return query select true,'accepted'::text,p_payload; return;
  end if;
  if p_authorization_id is null then
    review_required:=review_required or exists(select 1 from public.business_devices previous where previous.business_id=p_business_id and previous.device_id=p_device_id
      and ((previous.revoked_at is not null and p_recorded_at>=previous.revoked_at) or p_recorded_at>previous.expires_at));
  end if;
  if not review_required then return query select false,null::text,null::jsonb; return; end if;
  select * into existing from public.business_unverified_operations where business_id=p_business_id and operation_id=p_operation_id for update;
  if found then
    if existing.device_id=p_device_id and existing.actor_id=p_actor_id and existing.source=p_source and existing.payload=p_payload and existing.recorded_at=p_recorded_at then
      return query select true,existing.status,existing.payload; return;
    end if;
    raise exception 'Identificador de operación no verificable ya usado' using errcode='23505';
  end if;
  insert into public.business_unverified_operations(business_id,operation_id,device_id,actor_id,source,payload,recorded_at)
    values(p_business_id,p_operation_id,p_device_id,p_actor_id,p_source,p_payload,p_recorded_at);
  return query select true,'pending'::text,null::jsonb;
end;
$$;
revoke all on function public.submit_business_operation_for_review(uuid,uuid,text,uuid,text,jsonb,timestamptz,uuid) from public,anon;
grant execute on function public.submit_business_operation_for_review(uuid,uuid,text,uuid,text,jsonb,timestamptz,uuid) to authenticated;

create function public.list_business_unverified_operations(p_business_id uuid)
returns table(operation_id uuid,device_id text,device_name text,actor text,source text,payload jsonb,recorded_at timestamptz,received_at timestamptz,status text,review_reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'operations.review') then raise exception 'Permiso para revisar operaciones requerido' using errcode='42501'; end if;
  return query select o.operation_id,o.device_id,d.name,u.email::text,o.source,o.payload,o.recorded_at,o.received_at,o.status,o.review_reason
    from public.business_unverified_operations o
    left join lateral (select bd.name from public.business_devices bd where bd.business_id=o.business_id and bd.device_id=o.device_id order by bd.prepared_at desc limit 1) d on true
    join auth.users u on u.id=o.actor_id
    where o.business_id=p_business_id and o.status in ('pending','accepted','corrected')
    order by o.received_at,o.operation_id;
end;
$$;
revoke all on function public.list_business_unverified_operations(uuid) from public,anon;
grant execute on function public.list_business_unverified_operations(uuid) to authenticated;

create function public.review_business_unverified_operation(
  p_business_id uuid,p_operation_id uuid,p_decision text,p_corrected_payload jsonb,p_reason text
) returns void language plpgsql security definer set search_path = '' as $$
declare operation public.business_unverified_operations; required_permission text;
begin
  if not public.member_has_permission(p_business_id,'operations.review') then raise exception 'Permiso para revisar operaciones requerido' using errcode='42501'; end if;
  if p_decision not in ('accepted','corrected','rejected') or char_length(trim(p_reason)) not between 1 and 500
    or (p_decision='corrected' and (jsonb_typeof(p_corrected_payload)<>'object' or octet_length(p_corrected_payload::text)>65536))
    or (p_decision<>'corrected' and p_corrected_payload is not null) then raise exception 'Resolución de operación inválida'; end if;
  select * into operation from public.business_unverified_operations where business_id=p_business_id and operation_id=p_operation_id and status in ('pending','accepted','corrected') for update;
  if not found then raise exception 'La operación no tiene revisión pendiente'; end if;
  required_permission:=case when operation.source in ('account','item','delivery','cancel') then 'orders.write' else 'cash.collect' end;
  if p_decision<>'rejected' and not public.member_has_permission(p_business_id,required_permission) then
    raise exception 'También necesitas permiso para ejecutar la operación revisada' using errcode='42501';
  end if;
  update public.business_unverified_operations set payload=coalesce(p_corrected_payload,payload),status=p_decision,
    reviewed_by=auth.uid(),reviewed_at=now(),review_reason=trim(p_reason)
    where business_id=p_business_id and operation_id=p_operation_id;
  insert into public.business_unverified_operation_history(business_id,operation_id,source,decision,reason,reviewed_by,permission)
    values(p_business_id,p_operation_id,operation.source,p_decision,trim(p_reason),auth.uid(),case when p_decision='rejected' then 'operations.review' else required_permission end);
end;
$$;
revoke all on function public.review_business_unverified_operation(uuid,uuid,text,jsonb,text) from public,anon;
grant execute on function public.review_business_unverified_operation(uuid,uuid,text,jsonb,text) to authenticated;

create function public.list_business_unverified_operation_history(p_business_id uuid)
returns table(operation_id uuid,source text,decision text,reason text,reviewed_by text,permission text,reviewed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'operations.review') then raise exception 'Permiso para revisar operaciones requerido' using errcode='42501'; end if;
  return query select h.operation_id,h.source,h.decision,h.reason,u.email::text,h.permission,h.reviewed_at
    from public.business_unverified_operation_history h join auth.users u on u.id=h.reviewed_by
    where h.business_id=p_business_id order by h.reviewed_at desc;
end;
$$;
revoke all on function public.list_business_unverified_operation_history(uuid) from public,anon;
grant execute on function public.list_business_unverified_operation_history(uuid) to authenticated;

create function public.complete_business_unverified_operation(p_business_id uuid,p_operation_id uuid,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare operation public.business_unverified_operations; operation_applied boolean;
begin
  select * into operation from public.business_unverified_operations where business_id=p_business_id and operation_id=p_operation_id and status in ('accepted','corrected') for update;
  if not found or not exists(
    select 1 from public.business_devices d where d.business_id=p_business_id and d.device_id=operation.device_id and d.status='authorized'
      and operation.actor_id=any(d.authorized_user_ids) and auth.uid()=any(d.authorized_user_ids || array[d.prepared_by])
  ) then raise exception 'El celular original debe sincronizar la operación aprobada' using errcode='42501'; end if;
  operation_applied:=case operation.source
    when 'account' then exists(select 1 from public.business_accounts where business_id=p_business_id and opening_operation_id=p_operation_id)
    when 'item' then exists(select 1 from public.business_account_items where business_id=p_business_id and operation_id=p_operation_id)
    when 'payment' then exists(select 1 from public.business_account_payments where business_id=p_business_id and operation_id=p_operation_id)
    when 'delivery' then exists(select 1 from public.business_account_items where business_id=p_business_id and delivery_operation_id=p_operation_id)
    when 'cancel' then exists(select 1 from public.business_accounts where business_id=p_business_id and cancellation_operation_id=p_operation_id)
    when 'refund' then exists(select 1 from public.business_account_refunds where business_id=p_business_id and operation_id=p_operation_id)
    when 'correction' then exists(select 1 from public.business_payment_corrections where business_id=p_business_id and operation_id=p_operation_id)
    when 'cancel_item' then exists(select 1 from public.business_account_item_cancellations where business_id=p_business_id and operation_id=p_operation_id)
    else exists(select 1 from public.business_cash_movements where business_id=p_business_id and operation_id=p_operation_id)
  end;
  if not coalesce(operation_applied,false) then raise exception 'La operación aprobada aún no tiene efecto en el negocio' using errcode='55000'; end if;
  if char_length(trim(p_reason)) not between 1 and 500 then raise exception 'Indica cómo se aplicó la operación aprobada'; end if;
  update public.business_unverified_operations set status='applied' where business_id=p_business_id and operation_id=p_operation_id;
  insert into public.business_unverified_operation_history(business_id,operation_id,source,decision,reason,reviewed_by,permission)
    values(p_business_id,p_operation_id,operation.source,'applied',trim(p_reason),auth.uid(),case when operation.source in ('account','item','delivery','cancel') then 'orders.write' else 'cash.collect' end);
end;
$$;
revoke all on function public.complete_business_unverified_operation(uuid,uuid,text) from public,anon;
grant execute on function public.complete_business_unverified_operation(uuid,uuid,text) to authenticated;
