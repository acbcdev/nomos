-- Floor plan: the shape of each area, saved together with the tables on it.
-- A removed table is hidden, never deleted, so its accounts keep their history.
alter table public.test_businesses
  add column floor_areas jsonb not null default '[]' check (jsonb_typeof(floor_areas)='array');
alter table public.business_tables add column removed_at timestamptz;
alter table public.business_tables drop constraint business_tables_business_id_name_key;
create unique index business_tables_active_name on public.business_tables(business_id,name) where removed_at is null;

create function public.save_business_floor(p_business_id uuid,p_areas jsonb,p_tables jsonb,p_removed uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare entry jsonb;
begin
  if not public.member_has_permission(p_business_id,'tables.write') then raise exception 'Permiso para atender mesas requerido' using errcode='42501'; end if;
  perform 1 from public.test_businesses where id=p_business_id and 'pedidos'=any(enabled_modules) and 'mesas'=any(enabled_modules) for update;
  if not found then raise exception 'Mesas requiere Pedidos y debe estar habilitado'; end if;
  if exists(select 1 from public.business_tables where business_id=p_business_id and id=any(p_removed) and status='occupied') then
    raise exception 'Libera la mesa antes de quitarla del plano' using errcode='55000';
  end if;
  update public.business_tables set removed_at=now(),area=null,grid_col=null,grid_row=null
    where business_id=p_business_id and id=any(p_removed);
  -- Free every cell first so moves never collide halfway.
  update public.business_tables set area=null,grid_col=null,grid_row=null
    where business_id=p_business_id and id in (select (value->>'id')::uuid from jsonb_array_elements(p_tables));
  for entry in select value from jsonb_array_elements(p_tables) loop
    insert into public.business_tables(id,business_id,name,kind,area,grid_col,grid_row,created_by)
    values((entry->>'id')::uuid,p_business_id,trim(entry->>'name'),entry->>'kind',entry->>'area',(entry->>'col')::integer,(entry->>'row')::integer,auth.uid())
    on conflict (id) do update
      set name=excluded.name,kind=excluded.kind,area=excluded.area,grid_col=excluded.grid_col,grid_row=excluded.grid_row,removed_at=null
      where public.business_tables.business_id=p_business_id;
  end loop;
  update public.test_businesses set floor_areas=p_areas where id=p_business_id;
end;
$$;
revoke all on function public.save_business_floor(uuid,jsonb,jsonb,uuid[]) from public,anon;
grant execute on function public.save_business_floor(uuid,jsonb,jsonb,uuid[]) to authenticated;

create or replace function public.list_business_tables(p_business_id uuid)
returns setof public.business_tables language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.business_members where business_id=p_business_id and user_id=auth.uid()) then raise exception 'Membresía requerida' using errcode='42501'; end if;
  return query select * from public.business_tables where business_id=p_business_id and removed_at is null order by created_at,name;
end;
$$;

create or replace function public.build_business_device_snapshot(p_business_id uuid,p_user_ids uuid[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'business',to_jsonb(b)-'created_by'-'first_amount_at',
    'openCash',(select to_jsonb(c) from public.business_cash_registers c where c.business_id=b.id and c.status='open'),
    'members',coalesce((select jsonb_object_agg(m.user_id::text,m.permissions) from public.business_members m where m.business_id=b.id and m.user_id=any(p_user_ids)),'{}'::jsonb),
    'catalog',coalesce((select jsonb_agg(to_jsonb(p)-'created_at'-'updated_at') from public.business_products p where p.business_id=b.id and p.active),'[]'::jsonb),
    'openAccounts',coalesce((select jsonb_agg(to_jsonb(a)||jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(i) order by i.created_at) from public.business_account_items i where i.account_id=a.id),'[]'::jsonb)) order by a.created_at) from public.business_accounts a where a.business_id=b.id and (a.status='open' or (a.status='paid' and a.service_status='pending'))),'[]'::jsonb),
    'tables',coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at,t.name) from public.business_tables t where t.business_id=b.id and t.removed_at is null),'[]'::jsonb),
    'resources',jsonb_build_object('scope','business','accounts','all-open','tables','all')
  ) from public.test_businesses b where b.id=p_business_id;
$$;

-- An account opened offline on a table removed meanwhile brings the table back instead of hiding it.
create function public.restore_occupied_business_table()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status='occupied' and new.removed_at is not null then
    new.removed_at:=null;
    if exists(select 1 from public.business_tables t where t.business_id=new.business_id and t.name=new.name and t.removed_at is null and t.id<>new.id) then
      new.name:=left(new.name,69)||' (anterior)';
    end if;
  end if;
  return new;
end;
$$;
create trigger restore_occupied_business_table before update of status on public.business_tables
for each row execute function public.restore_occupied_business_table();
