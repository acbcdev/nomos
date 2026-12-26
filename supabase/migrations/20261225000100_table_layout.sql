-- Where each table sits on the floor: area, shape and the cell it takes inside that area.
-- A table without a cell is not arranged yet.
alter table public.business_tables
  add column area text check (char_length(trim(area)) between 1 and 80),
  add column kind text not null default 'cuadrada'
    check (kind in ('redonda','cuadrada','rectangular','rectangular4','sofa','alta')),
  add column grid_col integer check (grid_col between 1 and 12),
  add column grid_row integer check (grid_row between 1 and 10),
  add constraint business_tables_cell_complete
    check ((area is null) = (grid_col is null) and (area is null) = (grid_row is null));
create unique index business_tables_cell on public.business_tables(business_id,area,grid_col,grid_row);

create function public.set_business_table_layout(
  p_business_id uuid,p_table_id uuid,p_kind text,p_area text default null,p_col integer default null,p_row integer default null
) returns public.business_tables language plpgsql security definer set search_path = '' as $$
declare table_record public.business_tables;
begin
  if not public.member_has_permission(p_business_id,'tables.write') then raise exception 'Permiso para atender mesas requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'pedidos'=any(enabled_modules) and 'mesas'=any(enabled_modules)) then raise exception 'Mesas requiere Pedidos y debe estar habilitado'; end if;
  update public.business_tables set kind=p_kind,area=trim(p_area),grid_col=p_col,grid_row=p_row
    where id=p_table_id and business_id=p_business_id returning * into table_record;
  if not found then raise exception 'Mesa no encontrada' using errcode='P0002'; end if;
  return table_record;
end;
$$;
revoke all on function public.set_business_table_layout(uuid,uuid,text,text,integer,integer) from public,anon;
grant execute on function public.set_business_table_layout(uuid,uuid,text,text,integer,integer) to authenticated;
