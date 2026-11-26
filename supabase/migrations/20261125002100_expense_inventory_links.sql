create table public.business_expense_inventory_links(
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  expense_operation_id uuid not null references public.business_expenses(operation_id),
  inventory_operation_id uuid not null references public.business_inventory_movements(operation_id),
  linked_by uuid not null references auth.users(id),
  linked_at timestamptz not null default now(),
  primary key(business_id,expense_operation_id),
  unique(business_id,inventory_operation_id)
);
alter table public.business_expense_inventory_links enable row level security;
revoke all on public.business_expense_inventory_links from public,anon,authenticated;

create function public.link_business_expense_inventory(p_business_id uuid,p_expense_operation_id uuid,p_inventory_operation_id uuid)
returns public.business_expense_inventory_links language plpgsql security definer set search_path = '' as $$
declare existing public.business_expense_inventory_links; created public.business_expense_inventory_links;
begin
  if not public.member_has_permission(p_business_id,'expenses.write') or not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permisos de Gastos e Inventario requeridos' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'gastos'=any(enabled_modules) and 'inventario'=any(enabled_modules)) then raise exception 'Activa Gastos e Inventario para vincular registros' using errcode='55000'; end if;
  if not exists(select 1 from public.business_expenses where business_id=p_business_id and operation_id=p_expense_operation_id)
    or not exists(select 1 from public.business_inventory_movements where business_id=p_business_id and operation_id=p_inventory_operation_id) then raise exception 'Los dos registros deben pertenecer al negocio'; end if;
  select * into existing from public.business_expense_inventory_links where business_id=p_business_id and (expense_operation_id=p_expense_operation_id or inventory_operation_id=p_inventory_operation_id);
  if found then
    if existing.expense_operation_id=p_expense_operation_id and existing.inventory_operation_id=p_inventory_operation_id then return existing; end if;
    raise exception 'Uno de los registros ya está vinculado a otra operación' using errcode='23505';
  end if;
  insert into public.business_expense_inventory_links(business_id,expense_operation_id,inventory_operation_id,linked_by)
    values(p_business_id,p_expense_operation_id,p_inventory_operation_id,auth.uid()) returning * into created;
  return created;
end;
$$;
revoke all on function public.link_business_expense_inventory(uuid,uuid,uuid) from public,anon;
grant execute on function public.link_business_expense_inventory(uuid,uuid,uuid) to authenticated;

create function public.list_business_expense_inventory_links(p_business_id uuid)
returns table(expense_operation_id uuid,expense_description text,amount_minor_units text,inventory_operation_id uuid,item_name text,quantity_base numeric,linked_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'expenses.write') or not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permisos de Gastos e Inventario requeridos' using errcode='42501'; end if;
  return query select l.expense_operation_id,e.description,e.amount_minor_units,l.inventory_operation_id,i.name,m.quantity_base,l.linked_at
    from public.business_expense_inventory_links l join public.business_expenses e on e.operation_id=l.expense_operation_id
    join public.business_inventory_movements m on m.operation_id=l.inventory_operation_id join public.business_inventory_items i on i.id=m.item_id
    where l.business_id=p_business_id order by l.linked_at desc;
end;
$$;
revoke all on function public.list_business_expense_inventory_links(uuid) from public,anon;
grant execute on function public.list_business_expense_inventory_links(uuid) to authenticated;

create function public.list_business_inventory_movements(p_business_id uuid)
returns table(operation_id uuid,item_id uuid,item_name text,movement_kind text,quantity_base numeric,purchase_amount_minor_units text,operational_day date,created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'inventory.write') then raise exception 'Permiso para consultar Inventario requerido' using errcode='42501'; end if;
  return query select m.operation_id,m.item_id,i.name,m.movement_kind,m.quantity_base,m.purchase_amount_minor_units,m.operational_day,m.created_at
    from public.business_inventory_movements m join public.business_inventory_items i on i.id=m.item_id where m.business_id=p_business_id order by m.created_at desc;
end;
$$;
revoke all on function public.list_business_inventory_movements(uuid) from public,anon;
grant execute on function public.list_business_inventory_movements(uuid) to authenticated;
