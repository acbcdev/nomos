-- Enter with an emailed code: invitations, member names and self-registration of devices.
alter table public.business_members add column name text check (char_length(trim(name)) between 1 and 80);

create table public.business_invitations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  email text not null check (email=lower(trim(email)) and char_length(email) between 3 and 254),
  name text not null check (char_length(trim(name)) between 1 and 80),
  permissions jsonb not null default '{}' check (jsonb_typeof(permissions)='object'),
  status text not null default 'pending' check (status in ('pending','accepted','cancelled')),
  invited_by uuid not null references auth.users(id),
  accepted_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create unique index business_invitations_pending on public.business_invitations(business_id,email) where status='pending';
alter table public.business_invitations enable row level security;
revoke all on public.business_invitations from anon,authenticated;

create function public.create_business_invitation(p_business_id uuid,p_name text,p_email text,p_permissions jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare invited text := lower(trim(p_email));
begin
  if not public.member_has_permission(p_business_id,'team.manage') then raise exception 'Permiso de equipo requerido' using errcode='42501'; end if;
  if jsonb_typeof(p_permissions)<>'object' or exists(select 1 from jsonb_each(p_permissions) permission where permission.key not in ('business.configure','team.manage','catalog.manage','orders.write','tables.write','inventory.write','inventory.adjust','expenses.write','notes.write','devices.authorize','devices.revoke','operations.review','cash.open','cash.collect','costs.read','scheduled_orders.write') or jsonb_typeof(permission.value)<>'boolean') then raise exception 'Permisos inválidos'; end if;
  if invited !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Escribe un correo completo'; end if;
  if exists(select 1 from public.business_members m join auth.users u on u.id=m.user_id where m.business_id=p_business_id and lower(u.email)=invited) then
    raise exception 'Esa persona ya está en el equipo' using errcode='23505';
  end if;
  insert into public.business_invitations(business_id,email,name,permissions,invited_by)
  values(p_business_id,invited,trim(p_name),p_permissions,auth.uid())
  on conflict (business_id,email) where status='pending' do update set name=excluded.name,permissions=excluded.permissions;
end;
$$;
revoke all on function public.create_business_invitation(uuid,text,text,jsonb) from public,anon;
grant execute on function public.create_business_invitation(uuid,text,text,jsonb) to authenticated;

create function public.list_business_invitations(p_business_id uuid)
returns table(id uuid,name text,email text) language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'team.manage') then raise exception 'Permiso de equipo requerido' using errcode='42501'; end if;
  return query select i.id,i.name,i.email from public.business_invitations i where i.business_id=p_business_id and i.status='pending' order by i.created_at;
end;
$$;
revoke all on function public.list_business_invitations(uuid) from public,anon;
grant execute on function public.list_business_invitations(uuid) to authenticated;

create function public.cancel_business_invitation(p_business_id uuid,p_invitation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'team.manage') then raise exception 'Permiso de equipo requerido' using errcode='42501'; end if;
  update public.business_invitations set status='cancelled' where id=p_invitation_id and business_id=p_business_id and status='pending';
end;
$$;
revoke all on function public.cancel_business_invitation(uuid,uuid) from public,anon;
grant execute on function public.cancel_business_invitation(uuid,uuid) to authenticated;

-- Accepts a pending invitation and registers the calling person on this device.
-- Returns null when the email belongs to no business and has no invitation.
create function public.enter_business(p_device_id text,p_device_name text,p_name text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); my_email text; target uuid; invite public.business_invitations;
  previous public.business_devices; device public.business_devices; member_ids uuid[]; hours integer;
begin
  if me is null then raise exception 'Sesión requerida' using errcode='42501'; end if;
  if char_length(p_device_id) not between 8 and 120 then raise exception 'Dispositivo inválido'; end if;
  select lower(email) into my_email from auth.users where id=me and email_confirmed_at is not null;
  select business_id into target from public.business_members where user_id=me limit 1;

  -- Only one business per person for now: an invitation to a second one stays pending.
  select * into invite from public.business_invitations
    where email=my_email and status='pending' and (target is null or business_id=target)
    order by created_at limit 1 for update;
  if found then
    -- Only a session opened with a code proves the email belongs to this person.
    if not exists(select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]'::jsonb)) proof where proof->>'method'='otp') then
      raise exception 'Entra con un código para aceptar la invitación' using errcode='42501';
    end if;
    insert into public.business_members(business_id,user_id,permissions,can_write,name)
    values(invite.business_id,me,invite.permissions,coalesce((invite.permissions->>'orders.write')::boolean,false),invite.name)
    on conflict (business_id,user_id) do nothing;
    update public.business_invitations set status='accepted',accepted_by=me where id=invite.id;
    -- A password set before the email was proven must stop opening this account.
    update auth.users set encrypted_password='' where id=me;
    delete from auth.sessions where user_id=me and id<>(auth.jwt()->>'session_id')::uuid;
    update public.test_businesses set configuration_revision=configuration_revision+1 where id=invite.business_id;
    target:=invite.business_id;
  end if;
  if target is null then return null; end if;

  if trim(p_name)<>'' then
    update public.business_members set name=trim(p_name) where business_id=target and user_id=me and name is null;
  end if;

  select * into previous from public.business_devices
    where business_id=target and device_id=p_device_id order by prepared_at desc limit 1;
  if previous.status in ('revoked','lost') then
    raise exception 'Este dispositivo fue revocado. Pide que lo autoricen de nuevo.' using errcode='42501';
  end if;
  member_ids:=array(select distinct member_id from unnest(coalesce(previous.authorized_user_ids,'{}'::uuid[])||me) member_id
    where exists(select 1 from public.business_members m where m.business_id=target and m.user_id=member_id));
  select offline_hard_limit_hours into hours from public.test_businesses where id=target;
  -- One live authorization per device, so revoking it stops the device.
  if previous.status='authorized' then
    update public.business_devices set authorized_user_ids=member_ids,
      authorization_snapshot=public.build_business_device_snapshot(target,member_ids),
      turn_ends_at=now()+make_interval(hours=>hours),expires_at=now()+make_interval(hours=>hours),prepared_at=now(),prepared_by=me
      where id=previous.id returning * into device;
  else
    insert into public.business_devices(business_id,device_id,name,status,authorized_user_ids,authorization_snapshot,turn_ends_at,expires_at,prepared_by)
    values(target,p_device_id,trim(p_device_name),'authorized',member_ids,public.build_business_device_snapshot(target,member_ids),
      now()+make_interval(hours=>hours),now()+make_interval(hours=>hours),me)
    returning * into device;
  end if;
  update public.business_devices set status='revoked',revoked_at=now(),acknowledged_at=now()
    where business_id=target and device_id=p_device_id and status='authorized' and id<>device.id;

  return jsonb_build_object(
    'businessId',target,
    'business',(select name from public.test_businesses where id=target),
    'name',(select name from public.business_members where business_id=target and user_id=me),
    'authorizationId',device.id,
    'expiresAt',device.expires_at,
    'snapshot',device.authorization_snapshot,
    'members',(select jsonb_agg(jsonb_build_object('id',m.user_id,'email',u.email,'name',m.name,'permissions',m.permissions))
      from public.business_members m join auth.users u on u.id=m.user_id where m.business_id=target and m.user_id=any(member_ids))
  );
end;
$$;
revoke all on function public.enter_business(text,text,text) from public,anon;
grant execute on function public.enter_business(text,text,text) to authenticated;

drop function public.list_business_members(uuid);
create function public.list_business_members(p_business_id uuid)
returns table(user_id uuid,email text,permissions jsonb,name text) language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'team.manage') and not public.member_has_permission(p_business_id,'devices.authorize') then
    raise exception 'Permiso para ver equipo requerido' using errcode='42501';
  end if;
  return query select m.user_id,u.email::text,m.permissions,m.name from public.business_members m join auth.users u on u.id=m.user_id where m.business_id=p_business_id;
end;
$$;
revoke all on function public.list_business_members(uuid) from public,anon;
grant execute on function public.list_business_members(uuid) to authenticated;
