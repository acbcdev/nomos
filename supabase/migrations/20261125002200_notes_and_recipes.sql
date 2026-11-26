create table public.business_notes(
  id uuid primary key default gen_random_uuid(),
  operation_id uuid not null unique,
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  title text not null check(char_length(trim(title)) between 1 and 120),
  body text not null check(char_length(trim(body)) between 1 and 10000),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.business_notes enable row level security;
revoke all on public.business_notes from public,anon,authenticated;

create table public.business_recipes(
  id uuid not null,
  version integer not null check(version>0),
  operation_id uuid not null unique,
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  name text not null check(char_length(trim(name)) between 1 and 120),
  description text not null default '' check(char_length(description)<=2000),
  yield_quantity numeric(24,6),
  yield_unit text,
  current boolean not null default true,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  primary key(id,version),
  check((yield_quantity is null)=(yield_unit is null) and (yield_quantity is null or yield_quantity>0))
);
create unique index business_recipes_current_unique on public.business_recipes(id) where current;
alter table public.business_recipes enable row level security;
revoke all on public.business_recipes from public,anon,authenticated;

create table public.business_recipe_ingredients(
  recipe_id uuid not null,
  recipe_version integer not null,
  position integer not null check(position>=0),
  ingredient_name text not null check(char_length(trim(ingredient_name)) between 1 and 120),
  quantity numeric(24,6) not null check(quantity>0),
  unit text not null check(char_length(trim(unit)) between 1 and 20),
  inventory_item_id uuid references public.business_inventory_items(id),
  primary key(recipe_id,recipe_version,position),
  foreign key(recipe_id,recipe_version) references public.business_recipes(id,version) on delete cascade
);
alter table public.business_recipe_ingredients enable row level security;
revoke all on public.business_recipe_ingredients from public,anon,authenticated;

create function public.create_business_note(p_operation_id uuid,p_business_id uuid,p_title text,p_body text)
returns public.business_notes language plpgsql security definer set search_path = '' as $$
declare existing public.business_notes; created public.business_notes;
begin
  if not public.member_has_permission(p_business_id,'notes.write') then raise exception 'Permiso para editar Notas requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'notas'=any(enabled_modules)) then raise exception 'Notas está desactivado' using errcode='55000'; end if;
  if char_length(trim(p_title)) not between 1 and 120 or char_length(trim(p_body)) not between 1 and 10000 then raise exception 'Nota inválida'; end if;
  select * into existing from public.business_notes where operation_id=p_operation_id;
  if found then
    if existing.business_id=p_business_id and existing.title=trim(p_title) and existing.body=trim(p_body) then return existing; end if;
    raise exception 'Identificador de nota ya usado' using errcode='23505';
  end if;
  insert into public.business_notes(operation_id,business_id,title,body,created_by) values(p_operation_id,p_business_id,trim(p_title),trim(p_body),auth.uid()) returning * into created;
  return created;
end;
$$;
revoke all on function public.create_business_note(uuid,uuid,text,text) from public,anon;
grant execute on function public.create_business_note(uuid,uuid,text,text) to authenticated;

create function public.save_business_recipe(
  p_operation_id uuid,p_business_id uuid,p_recipe_id uuid,p_name text,p_description text,p_yield_quantity numeric,p_yield_unit text,p_ingredients jsonb
) returns public.business_recipes language plpgsql security definer set search_path = '' as $$
declare existing public.business_recipes; current_recipe public.business_recipes; created public.business_recipes; next_id uuid; next_version integer; line jsonb; pos integer:=0; ingredient_id uuid;
begin
  if not public.member_has_permission(p_business_id,'notes.write') then raise exception 'Permiso para editar Notas requerido' using errcode='42501'; end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'notas'=any(enabled_modules)) then raise exception 'Notas está desactivado' using errcode='55000'; end if;
  if char_length(trim(p_name)) not between 1 and 120 or char_length(p_description)>2000 or jsonb_typeof(p_ingredients)<>'array' or jsonb_array_length(p_ingredients)>100
    or (p_yield_quantity is null)<>(p_yield_unit is null) or (p_yield_quantity is not null and p_yield_quantity<=0) then raise exception 'Receta inválida'; end if;
  if exists(select 1 from public.business_recipes where operation_id=p_operation_id) then
    select * into existing from public.business_recipes where operation_id=p_operation_id;
    if existing.business_id=p_business_id then return existing; end if;
    raise exception 'Identificador de receta ya usado' using errcode='23505';
  end if;
  for line in select value from jsonb_array_elements(p_ingredients) loop
    if jsonb_typeof(line)<>'object' or line - 'name' - 'quantity' - 'unit' - 'inventory_item_id'<>'{}'::jsonb
      or jsonb_typeof(line->'name')<>'string' or jsonb_typeof(line->'quantity') not in ('number','string') or jsonb_typeof(line->'unit')<>'string'
      or char_length(trim(line->>'name')) not between 1 and 120 or (line->>'quantity')::numeric<=0 or char_length(trim(line->>'unit')) not between 1 and 20 then raise exception 'Ingrediente de receta inválido'; end if;
    ingredient_id:=nullif(line->>'inventory_item_id','')::uuid;
    if ingredient_id is not null and not exists(select 1 from public.business_inventory_items where id=ingredient_id and business_id=p_business_id and item_kind='ingredient') then raise exception 'El ingrediente vinculado pertenece a otro negocio'; end if;
  end loop;
  if p_recipe_id is null then next_id:=gen_random_uuid();next_version:=1;
  else
    select * into current_recipe from public.business_recipes where id=p_recipe_id and business_id=p_business_id and current for update;
    if not found then raise exception 'Receta no encontrada'; end if;
    next_id:=p_recipe_id;next_version:=current_recipe.version+1;
    update public.business_recipes set current=false where id=p_recipe_id and current;
  end if;
  insert into public.business_recipes(id,version,operation_id,business_id,name,description,yield_quantity,yield_unit,created_by)
    values(next_id,next_version,p_operation_id,p_business_id,trim(p_name),p_description,p_yield_quantity,p_yield_unit,auth.uid()) returning * into created;
  for line in select value from jsonb_array_elements(p_ingredients) loop
    ingredient_id:=nullif(line->>'inventory_item_id','')::uuid;
    insert into public.business_recipe_ingredients(recipe_id,recipe_version,position,ingredient_name,quantity,unit,inventory_item_id)
      values(next_id,next_version,pos,trim(line->>'name'),(line->>'quantity')::numeric,trim(line->>'unit'),ingredient_id);
    pos:=pos+1;
  end loop;
  return created;
end;
$$;
revoke all on function public.save_business_recipe(uuid,uuid,uuid,text,text,numeric,text,jsonb) from public,anon;
grant execute on function public.save_business_recipe(uuid,uuid,uuid,text,text,numeric,text,jsonb) to authenticated;

create function public.list_business_notes(p_business_id uuid)
returns setof public.business_notes language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'notes.write') then raise exception 'Permiso para consultar Notas requerido' using errcode='42501'; end if;
  return query select * from public.business_notes where business_id=p_business_id order by created_at desc;
end;
$$;
revoke all on function public.list_business_notes(uuid) from public,anon;
grant execute on function public.list_business_notes(uuid) to authenticated;

create function public.list_business_recipes(p_business_id uuid)
returns table(id uuid,version integer,name text,description text,yield_quantity numeric,yield_unit text,ingredients jsonb,created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'notes.write') then raise exception 'Permiso para consultar recetas requerido' using errcode='42501'; end if;
  return query select r.id,r.version,r.name,r.description,r.yield_quantity,r.yield_unit,
    coalesce((select jsonb_agg(jsonb_build_object('name',i.ingredient_name,'quantity',i.quantity::text,'unit',i.unit,'inventory_item_id',i.inventory_item_id) order by i.position) from public.business_recipe_ingredients i where i.recipe_id=r.id and i.recipe_version=r.version),'[]'::jsonb),r.created_at
    from public.business_recipes r where r.business_id=p_business_id and r.current order by r.name;
end;
$$;
revoke all on function public.list_business_recipes(uuid) from public,anon;
grant execute on function public.list_business_recipes(uuid) to authenticated;
