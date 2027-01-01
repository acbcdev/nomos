-- Nomos initial schema.
-- Members work offline; the server applies each operation exactly once.
-- Writes go through create_business, enter_business and apply_operation. Reads go through RLS.

create schema private;

create function private.all_permissions() returns text[] language sql immutable as $$
  select array[
    'businesses.write','members.write','products.write','accounts.write','orders.write','tables.write',
    'cash_registers.write','payments.write','payments.review','inventory.write','inventory.adjust',
    'expenses.write','notes.write','costs.read']
$$;

---------------------------------------------------------------------------
-- Tables
---------------------------------------------------------------------------

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  accent text not null default 'menta' check (accent in ('cuaderno','terracota','salvia','porcelana','pizarra','ciruela','mostaza','bruma','lino','nube','rosa','menta')),
  currency text not null default 'COP' check (currency ~ '^[A-Z]{3}$'),
  locale text not null default 'es-CO' check (locale in ('es-CO','es-MX','es-ES','en-US')),
  time_zone text not null default 'America/Bogota',
  day_start time not null default '00:00',
  modules text[] not null default '{pedidos}' check (modules <@ array['pedidos','mesas','encargos','inventario','gastos','notas']),
  payment_methods text[] not null default '{}' check (payment_methods <@ array['nequi','breb','tarjeta']),
  nequi_account text not null default '' check (char_length(nequi_account) <= 60),
  breb_key text not null default '' check (char_length(breb_key) <= 60),
  cash_entry_mode text not null default 'received' check (cash_entry_mode in ('exact','received')),
  counter_payment_timing text not null default 'after_service' check (counter_payment_timing in ('before_service','after_service')),
  takeout_payment_timing text not null default 'after_service' check (takeout_payment_timing in ('before_service','after_service')),
  counter_service_tracking boolean not null default true,
  takeout_service_tracking boolean not null default true,
  refund_mode text not null default 'disabled' check (refund_mode in ('disabled','total_only','total_and_items')),
  areas jsonb not null default '[]' check (jsonb_typeof(areas) = 'array')
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  user_id uuid unique references auth.users, -- one business per user for now
  email text not null check (email = lower(trim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  name text check (char_length(name) between 1 and 80),
  permissions text[] not null default '{}' check (permissions <@ private.all_permissions()),
  operation_id uuid, -- the invitation; empty for the founder
  unique (business_id, id),
  unique (business_id, email)
);

create table public.operations (
  id uuid primary key,
  business_id uuid not null references public.businesses on delete cascade,
  member_id uuid not null,
  type text not null,
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 65536),
  recorded_at timestamptz not null,
  received_at timestamptz not null default now(),
  operational_day date not null,
  unique (business_id, id),
  foreign key (business_id, member_id) references public.members (business_id, id)
);
create index on public.operations (business_id, operational_day);
-- Only a pending invitation is ever deleted, and it has authored nothing.
alter table public.members add foreign key (business_id, operation_id) references public.operations (business_id, id);

create table public.recipes (
  id uuid not null,
  version integer not null check (version > 0),
  business_id uuid not null,
  operation_id uuid not null,
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  yield_quantity numeric(24,6) check (yield_quantity > 0),
  yield_unit text,
  primary key (id, version),
  unique (business_id, id, version),
  check ((yield_quantity is null) = (yield_unit is null)),
  foreign key (business_id, operation_id) references public.operations (business_id, id)
);

create table public.products (
  id uuid primary key,
  business_id uuid not null references public.businesses on delete cascade,
  operation_id uuid not null,
  name text not null check (char_length(name) between 1 and 120),
  price bigint not null check (price >= 0),
  sale_mode text not null check (sale_mode in ('quantity','amount')),
  category text check (char_length(category) between 1 and 40),
  active boolean not null default true,
  recipe_id uuid,
  recipe_version integer,
  unique (business_id, id),
  check ((recipe_id is null) = (recipe_version is null)),
  foreign key (business_id, operation_id) references public.operations (business_id, id),
  foreign key (business_id, recipe_id, recipe_version) references public.recipes (business_id, id, version)
);

create table public.tables (
  id uuid primary key,
  business_id uuid not null references public.businesses on delete cascade,
  operation_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  shape text not null default 'cuadrada' check (shape in ('redonda','cuadrada','rectangular','rectangular4','sofa','alta')),
  area text check (char_length(area) between 1 and 80),
  grid_col integer check (grid_col between 1 and 12),
  grid_row integer check (grid_row between 1 and 10),
  removed_at timestamptz,
  unique (business_id, id),
  check ((area is null) = (grid_col is null) and (area is null) = (grid_row is null)),
  foreign key (business_id, operation_id) references public.operations (business_id, id)
);
create unique index on public.tables (business_id, name) where removed_at is null;
create unique index on public.tables (business_id, area, grid_col, grid_row);

create table public.accounts (
  id uuid primary key,
  business_id uuid not null references public.businesses on delete cascade,
  operation_id uuid not null,
  name text not null check (char_length(name) between 1 and 120),
  table_id uuid,
  mode text not null check (mode in ('counter','takeout')),
  status text not null default 'open' check (status in ('open','paid','cancelled')),
  -- Charging rules in force when the account was opened.
  cash_entry_mode text not null,
  payment_timing text not null,
  service_tracking boolean not null,
  unique (business_id, id),
  foreign key (business_id, operation_id) references public.operations (business_id, id),
  foreign key (business_id, table_id) references public.tables (business_id, id)
);
create index on public.accounts (business_id, status);

create table public.account_items (
  id uuid primary key,
  business_id uuid not null,
  operation_id uuid not null,
  account_id uuid not null,
  product_id uuid not null,
  name text not null,
  price bigint not null check (price >= 0),
  sale_mode text not null check (sale_mode in ('quantity','amount')),
  quantity integer check (quantity > 0), -- empty for a sale by amount, which counts as one unit
  amount bigint not null check (amount >= 0),
  ready_quantity integer not null default 0 check (ready_quantity >= 0),
  delivered_quantity integer not null default 0 check (delivered_quantity >= 0),
  cancelled_quantity integer not null default 0 check (cancelled_quantity >= 0),
  charged_quantity integer check (charged_quantity >= 0), -- units in the charge, once the account is paid
  unique (business_id, id),
  check ((sale_mode = 'quantity') = (quantity is not null)),
  check (ready_quantity + delivered_quantity + cancelled_quantity <= coalesce(quantity, 1)),
  foreign key (business_id, operation_id) references public.operations (business_id, id),
  foreign key (business_id, account_id) references public.accounts (business_id, id),
  foreign key (business_id, product_id) references public.products (business_id, id)
);
create index on public.account_items (account_id);

create table public.orders (
  id uuid primary key,
  business_id uuid not null references public.businesses on delete cascade,
  operation_id uuid not null,
  number integer not null,
  customer_name text not null check (char_length(customer_name) between 1 and 120),
  phone text not null default '' check (char_length(phone) <= 40),
  due_date date not null,
  due_time time not null,
  note text not null default '' check (char_length(note) <= 500),
  products jsonb not null check (jsonb_typeof(products) = 'array' and jsonb_array_length(products) between 1 and 100),
  total bigint not null check (total > 0),
  status text not null default 'pending' check (status in ('pending','delivered')),
  unique (business_id, id),
  unique (business_id, number),
  foreign key (business_id, operation_id) references public.operations (business_id, id)
);

create table public.cash_registers (
  id uuid primary key,
  business_id uuid not null references public.businesses on delete cascade,
  operation_id uuid not null,
  opening_amount bigint not null check (opening_amount >= 0),
  counted_amount bigint check (counted_amount >= 0),
  closing_operation_id uuid,
  unique (business_id, id),
  check ((counted_amount is null) = (closing_operation_id is null)),
  foreign key (business_id, operation_id) references public.operations (business_id, id),
  foreign key (business_id, closing_operation_id) references public.operations (business_id, id)
);
create unique index on public.cash_registers (business_id) where closing_operation_id is null;

create table public.payments (
  id uuid primary key,
  business_id uuid not null references public.businesses on delete cascade,
  operation_id uuid not null,
  account_id uuid,
  order_id uuid,
  cash_register_id uuid not null,
  method text not null check (method in ('efectivo','nequi','breb','tarjeta')),
  amount bigint not null check (amount > 0),
  received bigint not null,
  reference text not null default '' check (char_length(reference) <= 60),
  status text not null default 'valid' check (status in ('valid','review','duplicate')),
  unique (business_id, id),
  check (num_nonnulls(account_id, order_id) = 1),
  check (received >= amount),
  foreign key (business_id, operation_id) references public.operations (business_id, id),
  foreign key (business_id, account_id) references public.accounts (business_id, id),
  foreign key (business_id, order_id) references public.orders (business_id, id),
  foreign key (business_id, cash_register_id) references public.cash_registers (business_id, id)
);
create index on public.payments (cash_register_id);
create index on public.payments (account_id);

create table public.refunds (
  id uuid primary key,
  business_id uuid not null references public.businesses on delete cascade,
  operation_id uuid not null,
  payment_id uuid not null,
  cash_register_id uuid not null,
  account_item_id uuid,
  quantity integer check (quantity > 0),
  amount bigint not null check (amount > 0),
  reason text not null check (char_length(reason) between 1 and 500),
  status text not null default 'valid' check (status in ('valid','review','duplicate')),
  foreign key (business_id, operation_id) references public.operations (business_id, id),
  foreign key (business_id, payment_id) references public.payments (business_id, id),
  foreign key (business_id, cash_register_id) references public.cash_registers (business_id, id),
  foreign key (business_id, account_item_id) references public.account_items (business_id, id)
);
create index on public.refunds (payment_id);

create table public.cash_movements (
  id uuid primary key,
  business_id uuid not null references public.businesses on delete cascade,
  operation_id uuid not null,
  cash_register_id uuid not null,
  direction text not null check (direction in ('in','out')),
  amount bigint not null check (amount > 0),
  reason text not null check (char_length(reason) between 1 and 500),
  foreign key (business_id, operation_id) references public.operations (business_id, id),
  foreign key (business_id, cash_register_id) references public.cash_registers (business_id, id)
);

create table public.expenses (
  id uuid primary key,
  business_id uuid not null references public.businesses on delete cascade,
  operation_id uuid not null,
  amount bigint not null check (amount > 0),
  description text not null check (char_length(description) between 1 and 500),
  receipt_path text check (receipt_path = business_id::text || '/' || operation_id::text),
  cash_register_id uuid,
  unique (business_id, id),
  foreign key (business_id, operation_id) references public.operations (business_id, id),
  foreign key (business_id, cash_register_id) references public.cash_registers (business_id, id)
);

create table public.inventory_items (
  id uuid primary key,
  business_id uuid not null references public.businesses on delete cascade,
  operation_id uuid not null,
  name text not null check (char_length(name) between 1 and 120),
  kind text not null check (kind in ('ingredient','product')),
  unit text not null check (unit in ('mg','g','kg','ml','l','unit')),
  product_id uuid,
  active boolean not null default true,
  unique (business_id, id),
  check ((kind = 'product') = (product_id is not null)),
  check (kind <> 'product' or unit = 'unit'),
  foreign key (business_id, operation_id) references public.operations (business_id, id),
  foreign key (business_id, product_id) references public.products (business_id, id)
);
create unique index on public.inventory_items (product_id) where active;

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  operation_id uuid not null,
  inventory_item_id uuid not null,
  type text not null check (type in ('purchase','entry','consumption','loss','return','count')),
  quantity numeric(24,6) not null, -- signed, in the item's base unit
  cost bigint check (cost >= 0),
  package_quantity integer check (package_quantity > 0),
  package_content numeric(24,6) check (package_content > 0), -- in the item's base unit
  expense_id uuid,
  account_item_id uuid,
  reason text check (char_length(reason) between 3 and 500),
  foreign key (business_id, operation_id) references public.operations (business_id, id),
  foreign key (business_id, inventory_item_id) references public.inventory_items (business_id, id),
  foreign key (business_id, expense_id) references public.expenses (business_id, id),
  foreign key (business_id, account_item_id) references public.account_items (business_id, id)
);
create index on public.inventory_movements (inventory_item_id);
create unique index on public.inventory_movements (expense_id);

create table public.notes (
  id uuid primary key,
  business_id uuid not null references public.businesses on delete cascade,
  operation_id uuid not null,
  name text not null check (char_length(name) between 1 and 120),
  text text not null check (char_length(text) between 1 and 10000),
  foreign key (business_id, operation_id) references public.operations (business_id, id)
);

create table public.recipe_ingredients (
  business_id uuid not null,
  recipe_id uuid not null,
  version integer not null,
  position integer not null check (position >= 0),
  name text not null check (char_length(name) between 1 and 120),
  quantity numeric(24,6) not null check (quantity > 0),
  unit text not null check (char_length(unit) between 1 and 20),
  inventory_item_id uuid,
  primary key (recipe_id, version, position),
  foreign key (business_id, recipe_id, version) references public.recipes (business_id, id, version) on delete cascade,
  foreign key (business_id, inventory_item_id) references public.inventory_items (business_id, id)
);

---------------------------------------------------------------------------
-- Write interface
---------------------------------------------------------------------------

create function public.create_business(p_name text, p_member_name text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare created uuid; my_email text;
begin
  select lower(email) into my_email from auth.users where id = auth.uid();
  if my_email is null then raise exception 'Sesión con correo requerida' using errcode = '42501'; end if;
  insert into public.businesses (name) values (trim(p_name)) returning id into created;
  insert into public.members (business_id, user_id, email, name, permissions)
  values (created, auth.uid(), my_email, nullif(trim(p_member_name), ''), private.all_permissions());
  return created;
end $$;

-- Links the user to a pending invitation. Returns their business, or null if they have none.
create function public.enter_business(p_name text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); mine public.members; invite public.members;
begin
  if me is null then raise exception 'Sesión requerida' using errcode = '42501'; end if;
  select * into mine from public.members where user_id = me;
  if not found then
    select m.* into invite from public.members m
      join auth.users u on lower(u.email) = m.email and u.id = me and u.email_confirmed_at is not null
      join public.operations o on o.id = m.operation_id
      where m.user_id is null
      order by o.received_at limit 1 for update of m;
    if not found then return null; end if;
    -- Only a session opened with a code proves the email belongs to this person.
    if not exists (select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]')) proof where proof ->> 'method' = 'otp') then
      raise exception 'Entra con un código para aceptar la invitación' using errcode = '42501';
    end if;
    update public.members set user_id = me where id = invite.id returning * into mine;
    -- A password set before the email was proven must stop opening this account.
    update auth.users set encrypted_password = '' where id = me;
    delete from auth.sessions where user_id = me and id <> (auth.jwt() ->> 'session_id')::uuid;
  end if;
  update public.members set name = nullif(trim(p_name), '') where id = mine.id and name is null;
  return mine.business_id;
end $$;

-- Each operation type has one function private.op_<type>; this is the only way to reach them.
-- Rejections keep a code PostgREST answers with 4xx: the phone takes a 5xx (P0002, 55000) as a failure and stops sending.
create function public.apply_operation(p_id uuid, p_business_id uuid, p_type text, p_data jsonb, p_recorded_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare actor public.members; business public.businesses; op public.operations; permission text; module text;
begin
  -- ponytail: one lock per business serializes its writes, so no handler locks rows of its own.
  select * into business from public.businesses where id = p_business_id
    and exists (select 1 from public.members where business_id = p_business_id and user_id = auth.uid())
    for update;
  select * into actor from public.members where business_id = p_business_id and user_id = auth.uid();
  if actor.id is null then raise exception 'No perteneces a este negocio' using errcode = '42501'; end if;

  select * into op from public.operations where id = p_id;
  if found then
    if op.business_id = p_business_id and op.member_id = actor.id and op.type = p_type
      and op.data = p_data and op.recorded_at = p_recorded_at then return; end if;
    raise exception 'Identificador de operación ya usado' using errcode = '23505';
  end if;

  select r.permission, r.module into permission, module from (values
    ('business.save', 'businesses.write', null),
    ('member.invite', 'members.write', null),
    ('member.cancel', 'members.write', null),
    ('member.permissions', 'members.write', null),
    ('product.save', 'products.write', null),
    ('product.recipe', 'inventory.write', 'inventario'),
    ('floor.save', 'tables.write', 'mesas'),
    ('account.create', 'accounts.write', 'pedidos'),
    ('account.rename', 'accounts.write', 'pedidos'),
    ('account.cancel', 'accounts.write', 'pedidos'),
    ('item.add', 'accounts.write', 'pedidos'),
    ('item.move', 'accounts.write', 'mesas'),
    ('item.prepare', 'accounts.write', 'pedidos'),
    ('item.deliver', 'accounts.write', 'pedidos'),
    ('item.cancel', 'accounts.write', 'pedidos'),
    ('order.create', 'orders.write', 'encargos'),
    ('order.deliver', 'orders.write', 'encargos'),
    ('payment.create', 'payments.write', null),
    ('payment.correct', 'payments.write', null),
    ('payment.review', 'payments.review', null),
    ('refund.create', 'payments.write', null),
    ('refund.review', 'payments.review', null),
    ('cash.open', 'cash_registers.write', null),
    ('cash.close', 'cash_registers.write', null),
    ('cash.movement', 'payments.write', null),
    ('expense.create', 'expenses.write', 'gastos'),
    ('expense.link', 'expenses.write', 'gastos'),
    ('inventory.item', 'inventory.write', 'inventario'),
    ('inventory.entry', 'inventory.write', 'inventario'),
    ('inventory.adjust', 'inventory.adjust', 'inventario'),
    ('note.create', 'notes.write', 'notas'),
    ('recipe.save', 'notes.write', 'notas')
  ) r(type, permission, module) where r.type = p_type;
  if not found then raise exception 'Tipo de operación desconocido'; end if;
  if not permission = any (actor.permissions) then raise exception 'Permiso requerido: %', permission using errcode = '42501'; end if;
  if module is not null and not module = any (business.modules) then
    raise exception 'El módulo % está desactivado', module;
  end if;

  insert into public.operations (id, business_id, member_id, type, data, recorded_at, operational_day)
  values (p_id, p_business_id, actor.id, p_type, p_data, p_recorded_at,
    ((p_recorded_at at time zone business.time_zone) - business.day_start)::date)
  returning * into op;
  execute format('select private.%I($1)', 'op_' || replace(p_type, '.', '_')) using op;
end $$;

---------------------------------------------------------------------------
-- Helpers
---------------------------------------------------------------------------

-- A required value of an operation.
create function private.need(data jsonb, key text) returns text language plpgsql immutable as $$
begin
  if coalesce(trim(data ->> key), '') = '' then raise exception 'Falta el dato %', key; end if;
  return trim(data ->> key);
end $$;

create function private.found_or_fail(ok boolean, what text) returns void language plpgsql immutable as $$
begin
  if not ok then raise exception '% no encontrado', what; end if;
end $$;

-- For operations that touch a second area besides the one their type belongs to.
create function private.require(o public.operations, p_permission text, p_module text default null) returns void
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.members where id = o.member_id and p_permission = any (permissions)) then
    raise exception 'Permiso requerido: %', p_permission using errcode = '42501';
  end if;
  if p_module is not null and not exists (select 1 from public.businesses where id = o.business_id and p_module = any (modules)) then
    raise exception 'El módulo % está desactivado', p_module;
  end if;
end $$;

---------------------------------------------------------------------------
-- Business, team and catalog
---------------------------------------------------------------------------

create function private.op_business_save(o public.operations) returns void language plpgsql set search_path = '' as $$
declare old public.businesses; new public.businesses;
begin
  select * into old from public.businesses where id = o.business_id;
  new := jsonb_populate_record(old, o.data - 'id' - 'areas');
  new.name := trim(new.name);
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new.time_zone) then raise exception 'Zona horaria inválida'; end if;
  if new.modules && array['mesas','encargos'] and not 'pedidos' = any (new.modules) then raise exception 'Mesas y Encargos requieren Pedidos'; end if;
  if new.currency <> old.currency and exists (select 1 from public.payments where business_id = o.business_id) then
    raise exception 'La moneda ya está fijada';
  end if;
  if 'pedidos' = any (old.modules) and not 'pedidos' = any (new.modules)
    and (exists (select 1 from public.accounts where business_id = o.business_id and status = 'open')
      or exists (select 1 from public.orders where business_id = o.business_id and status = 'pending')) then
    raise exception 'Termina las cuentas y los encargos antes de desactivar Pedidos';
  end if;
  if 'mesas' = any (old.modules) and not 'mesas' = any (new.modules)
    and exists (select 1 from public.accounts where business_id = o.business_id and status = 'open' and table_id is not null) then
    raise exception 'Termina las cuentas en mesas antes de desactivar Mesas';
  end if;
  update public.businesses set (name, accent, currency, locale, time_zone, day_start, modules, payment_methods,
      nequi_account, breb_key, cash_entry_mode, counter_payment_timing, takeout_payment_timing,
      counter_service_tracking, takeout_service_tracking, refund_mode)
    = (new.name, new.accent, new.currency, new.locale, new.time_zone, new.day_start, new.modules, new.payment_methods,
      new.nequi_account, new.breb_key, new.cash_entry_mode, new.counter_payment_timing, new.takeout_payment_timing,
      new.counter_service_tracking, new.takeout_service_tracking, new.refund_mode)
    where id = o.business_id;
end $$;

create function private.permissions(data jsonb) returns text[] language sql immutable as $$
  select coalesce(array_agg(value), '{}') from jsonb_array_elements_text(data -> 'permissions')
$$;

create function private.op_member_invite(o public.operations) returns void language plpgsql set search_path = '' as $$
begin
  insert into public.members as m (id, business_id, email, name, permissions, operation_id)
  values (o.id, o.business_id, lower(private.need(o.data, 'email')), private.need(o.data, 'name'), private.permissions(o.data), o.id)
  on conflict (business_id, email) do update set name = excluded.name, permissions = excluded.permissions
    where m.user_id is null;
  if not found then raise exception 'Ese miembro ya está en el equipo' using errcode = '23505'; end if;
end $$;

create function private.op_member_cancel(o public.operations) returns void language plpgsql set search_path = '' as $$
begin
  delete from public.members where business_id = o.business_id and id = (o.data ->> 'member_id')::uuid and user_id is null;
  perform private.found_or_fail(found, 'Invitación pendiente');
end $$;

create function private.op_member_permissions(o public.operations) returns void language plpgsql set search_path = '' as $$
begin
  if jsonb_typeof(o.data -> 'permissions') is distinct from 'array' then raise exception 'Faltan los permisos'; end if;
  update public.members set permissions = private.permissions(o.data)
    where business_id = o.business_id and id = (o.data ->> 'member_id')::uuid;
  perform private.found_or_fail(found, 'Miembro');
  if not exists (select 1 from public.members where business_id = o.business_id and user_id is not null and 'members.write' = any (permissions)) then
    raise exception 'Siempre debe quedar alguien que gestione el equipo';
  end if;
end $$;

create function private.op_product_save(o public.operations) returns void language plpgsql set search_path = '' as $$
declare target uuid := (o.data ->> 'product_id')::uuid;
  new_category text := nullif(trim(o.data ->> 'category'), '');
begin
  if target is null then
    insert into public.products (id, business_id, operation_id, name, price, sale_mode, category, active)
    values (o.id, o.business_id, o.id, private.need(o.data, 'name'), private.need(o.data, 'price')::bigint,
      private.need(o.data, 'sale_mode'), new_category, coalesce((o.data ->> 'active')::boolean, true));
    return;
  end if;
  update public.products set name = private.need(o.data, 'name'), price = private.need(o.data, 'price')::bigint,
      sale_mode = private.need(o.data, 'sale_mode'), category = new_category,
      active = coalesce((o.data ->> 'active')::boolean, true)
    where business_id = o.business_id and id = target;
  perform private.found_or_fail(found, 'Producto');
  if o.data ->> 'sale_mode' <> 'quantity' and exists (select 1 from public.products p where p.id = target
      and (p.recipe_id is not null or exists (select 1 from public.inventory_items i where i.product_id = p.id and i.active))) then
    raise exception 'Un producto con existencias controladas se vende por cantidad';
  end if;
end $$;

---------------------------------------------------------------------------
-- Tables and accounts
-- The row an operation creates takes the operation's id, so later offline operations can point at it.
---------------------------------------------------------------------------

create function private.op_floor_save(o public.operations) returns void language plpgsql set search_path = '' as $$
declare entry jsonb; removed uuid[];
begin
  removed := array(select value::uuid from jsonb_array_elements_text(coalesce(o.data -> 'removed', '[]')));
  if exists (select 1 from public.accounts where business_id = o.business_id and status = 'open' and table_id = any (removed)) then
    raise exception 'La mesa tiene cuentas abiertas';
  end if;
  update public.tables set removed_at = o.recorded_at, area = null, grid_col = null, grid_row = null
    where business_id = o.business_id and id = any (removed);
  -- Free every moved cell first so that two tables can swap places.
  update public.tables set area = null, grid_col = null, grid_row = null where business_id = o.business_id
    and id in (select (value ->> 'id')::uuid from jsonb_array_elements(o.data -> 'tables'));
  for entry in select value from jsonb_array_elements(o.data -> 'tables') loop
    insert into public.tables as t (id, business_id, operation_id, name, shape, area, grid_col, grid_row)
    values ((entry ->> 'id')::uuid, o.business_id, o.id, private.need(entry, 'name'), private.need(entry, 'shape'),
      entry ->> 'area', (entry ->> 'col')::integer, (entry ->> 'row')::integer)
    on conflict (id) do update set name = excluded.name, shape = excluded.shape, area = excluded.area,
      grid_col = excluded.grid_col, grid_row = excluded.grid_row, removed_at = null
      where t.business_id = o.business_id;
    perform private.found_or_fail(found, 'Mesa');
  end loop;
  update public.businesses set areas = o.data -> 'areas' where id = o.business_id;
end $$;

create function private.op_account_create(o public.operations) returns void language plpgsql set search_path = '' as $$
declare business public.businesses; target uuid := (o.data ->> 'table_id')::uuid; mode text := private.need(o.data, 'mode');
begin
  select * into business from public.businesses where id = o.business_id;
  if target is not null and (not 'mesas' = any (business.modules)
    or not exists (select 1 from public.tables where business_id = o.business_id and id = target and removed_at is null)) then
    raise exception 'Mesa no disponible';
  end if;
  insert into public.accounts (id, business_id, operation_id, name, table_id, mode, cash_entry_mode, payment_timing, service_tracking)
  values (o.id, o.business_id, o.id, private.need(o.data, 'name'), target, mode, business.cash_entry_mode,
    case mode when 'counter' then business.counter_payment_timing else business.takeout_payment_timing end,
    case mode when 'counter' then business.counter_service_tracking else business.takeout_service_tracking end);
end $$;

create function private.open_account(p_business_id uuid, p_account_id uuid) returns public.accounts
language plpgsql set search_path = '' as $$
declare account public.accounts;
begin
  select * into account from public.accounts where business_id = p_business_id and id = p_account_id and status = 'open';
  perform private.found_or_fail(found, 'Cuenta abierta');
  return account;
end $$;

-- What an account still charges: cancelled units are free.
create function private.account_total(p_account_id uuid) returns bigint language sql stable set search_path = '' as $$
  select coalesce(sum(case when quantity is null then amount * (1 - cancelled_quantity)
    else price * (quantity - cancelled_quantity) end), 0)::bigint
  from public.account_items where account_id = p_account_id
$$;

create function private.close_if_empty(p_account_id uuid) returns void language sql set search_path = '' as $$
  update public.accounts a set status = 'cancelled' where a.id = p_account_id and a.status = 'open'
    and not exists (select 1 from public.account_items i where i.account_id = a.id and i.cancelled_quantity < coalesce(i.quantity, 1))
    and not exists (select 1 from public.payments p where p.account_id = a.id)
$$;

create function private.op_account_rename(o public.operations) returns void language plpgsql set search_path = '' as $$
begin
  perform private.open_account(o.business_id, (o.data ->> 'account_id')::uuid);
  update public.accounts set name = private.need(o.data, 'name') where id = (o.data ->> 'account_id')::uuid;
end $$;

create function private.op_account_cancel(o public.operations) returns void language plpgsql set search_path = '' as $$
declare account public.accounts;
begin
  perform private.need(o.data, 'reason');
  account := private.open_account(o.business_id, (o.data ->> 'account_id')::uuid);
  perform private.close_if_empty(account.id);
  if not exists (select 1 from public.accounts where id = account.id and status = 'cancelled') then
    raise exception 'Cancela primero los productos de la cuenta';
  end if;
end $$;

-- A value the product has or once had: an offline sale keeps the name and price of its moment.
create function private.recorded(product public.products, key text, asked text, current_value text, at timestamptz) returns text
language plpgsql stable set search_path = '' as $$
declare saves text[];
begin
  -- Every value this product was saved with, newest first, with those already in force at the moment of the sale ahead.
  select array_agg(trim(data ->> key) order by recorded_at <= at desc, recorded_at desc) into saves
    from public.operations where business_id = product.business_id and type = 'product.save'
    and (id = product.id or data ->> 'product_id' = product.id::text);
  if asked is null then return coalesce(saves[1], current_value); end if;
  if asked = current_value or asked = any (saves) then return asked; end if;
  raise exception 'El producto nunca tuvo ese %', case key when 'price' then 'precio' else 'nombre' end;
end $$;

create function private.deliver(o public.operations, item public.account_items, units integer) returns void
language plpgsql set search_path = '' as $$
declare account public.accounts;
begin
  select * into account from public.accounts where id = item.account_id;
  if account.payment_timing = 'before_service' and account.status <> 'paid' then
    raise exception 'Cobra la cuenta antes de entregar los productos';
  end if;
  update public.account_items set delivered_quantity = delivered_quantity + units,
    ready_quantity = greatest(ready_quantity - units, 0) where id = item.id;
  if item.sale_mode = 'quantity' then perform private.consume(o, item.product_id, units, item.id); end if;
end $$;

create function private.op_item_add(o public.operations) returns void language plpgsql set search_path = '' as $$
declare account public.accounts; product public.products; item public.account_items; price bigint; name text; quantity integer; amount bigint;
begin
  account := private.open_account(o.business_id, (o.data ->> 'account_id')::uuid);
  select * into product from public.products where business_id = o.business_id and id = (o.data ->> 'product_id')::uuid and active;
  perform private.found_or_fail(found, 'Producto activo');
  price := private.recorded(product, 'price', o.data ->> 'price', product.price::text, o.recorded_at)::bigint;
  name := private.recorded(product, 'name', trim(o.data ->> 'name'), product.name, o.recorded_at);
  if product.sale_mode = 'quantity' then
    quantity := private.need(o.data, 'quantity')::integer;
    if quantity not between 1 and 100000 then raise exception 'Cantidad inválida'; end if;
    amount := price * quantity;
  else
    amount := private.need(o.data, 'amount')::bigint;
    if amount <= 0 then raise exception 'Importe inválido'; end if;
  end if;
  insert into public.account_items (id, business_id, operation_id, account_id, product_id, name, price, sale_mode, quantity, amount)
  values (o.id, o.business_id, o.id, account.id, product.id, name, price, product.sale_mode, quantity, amount)
  returning * into item;
  if (o.data ->> 'delivered')::boolean then perform private.deliver(o, item, coalesce(quantity, 1)); end if;
end $$;

create function private.item(o public.operations) returns public.account_items language plpgsql set search_path = '' as $$
declare item public.account_items;
begin
  select i.* into item from public.account_items i join public.accounts a on a.id = i.account_id and a.status <> 'cancelled'
    where i.business_id = o.business_id and i.id = (o.data ->> 'account_item_id')::uuid;
  perform private.found_or_fail(found, 'Producto de la cuenta');
  return item;
end $$;

-- The units an operation moves; a sale by amount is always one whole unit.
create function private.units(o public.operations, item public.account_items, available integer) returns integer
language plpgsql immutable set search_path = '' as $$
declare units integer := coalesce((o.data ->> 'quantity')::integer, available);
begin
  if item.quantity is null and o.data ->> 'quantity' is not null then raise exception 'La venta por importe se mueve completa'; end if;
  if units < 1 or units > available then raise exception 'Cantidad inválida'; end if;
  return units;
end $$;

create function private.op_item_prepare(o public.operations) returns void language plpgsql set search_path = '' as $$
declare item public.account_items := private.item(o);
begin
  if exists (select 1 from public.accounts where id = item.account_id and not service_tracking) then
    raise exception 'Esta cuenta no lleva seguimiento de preparación';
  end if;
  update public.account_items set ready_quantity = ready_quantity + private.units(o, item,
    coalesce(item.quantity, 1) - item.ready_quantity - item.delivered_quantity - item.cancelled_quantity) where id = item.id;
end $$;

create function private.op_item_deliver(o public.operations) returns void language plpgsql set search_path = '' as $$
declare item public.account_items := private.item(o);
begin
  perform private.deliver(o, item, private.units(o, item,
    coalesce(item.quantity, 1) - item.delivered_quantity - item.cancelled_quantity));
end $$;

create function private.op_item_cancel(o public.operations) returns void language plpgsql set search_path = '' as $$
declare item public.account_items := private.item(o); charge public.payments;
begin
  perform private.need(o.data, 'reason');
  update public.account_items set
    cancelled_quantity = cancelled_quantity + private.units(o, item, coalesce(item.quantity, 1) - item.delivered_quantity - item.cancelled_quantity),
    ready_quantity = least(ready_quantity, coalesce(quantity, 1) - delivered_quantity - cancelled_quantity
      - private.units(o, item, coalesce(item.quantity, 1) - item.delivered_quantity - item.cancelled_quantity))
    where id = item.id;
  -- A charged unit is cancelled only once its money was returned, by item or with the whole charge.
  select * into item from public.account_items where id = item.id;
  select p.* into charge from public.payments p join public.operations made on made.id = p.operation_id
    where p.account_id = item.account_id and p.status = 'valid' order by made.received_at limit 1;
  if found
    and charge.amount > coalesce((select sum(r.amount) from public.refunds r where r.payment_id = charge.id and r.status <> 'duplicate'), 0)
    and item.charged_quantity - (coalesce(item.quantity, 1) - item.cancelled_quantity)
      > coalesce((select sum(coalesce(r.quantity, 1)) from public.refunds r where r.account_item_id = item.id and r.status <> 'duplicate'), 0) then
    raise exception 'Reembolsa el producto antes de cancelarlo';
  end if;
  perform private.close_if_empty(item.account_id);
end $$;

create function private.op_item_move(o public.operations) returns void language plpgsql set search_path = '' as $$
declare item public.account_items := private.item(o); source public.accounts; destination public.accounts;
  movable integer; units integer; delivered integer; ready integer;
begin
  source := private.open_account(o.business_id, item.account_id);
  destination := private.open_account(o.business_id, (o.data ->> 'account_id')::uuid);
  if source.id = destination.id or source.table_id is null or source.table_id is distinct from destination.table_id then
    raise exception 'El destino debe ser otra cuenta de la misma mesa';
  end if;
  if coalesce((o.data ->> 'quantity')::integer, item.quantity) is not distinct from item.quantity then
    if item.quantity is null and o.data ->> 'quantity' is not null then raise exception 'La venta por importe se mueve completa'; end if;
    update public.account_items set account_id = destination.id where id = item.id;
    return;
  end if;
  movable := coalesce(item.quantity, 1) - item.cancelled_quantity;
  units := private.units(o, item, movable);
  delivered := item.delivered_quantity * units / movable;
  -- Ready and delivered units are disjoint: round them together so neither side exceeds its quantity.
  ready := (item.ready_quantity + item.delivered_quantity) * units / movable - delivered;
  update public.account_items set quantity = quantity - units, amount = price * (quantity - units),
    ready_quantity = ready_quantity - ready, delivered_quantity = delivered_quantity - delivered where id = item.id;
  insert into public.account_items (id, business_id, operation_id, account_id, product_id, name, price, sale_mode,
    quantity, amount, ready_quantity, delivered_quantity)
  values (o.id, o.business_id, o.id, destination.id, item.product_id, item.name, item.price, item.sale_mode,
    units, item.price * units, ready, delivered);
end $$;

---------------------------------------------------------------------------
-- Payments and cash
---------------------------------------------------------------------------

create function private.register(o public.operations) returns uuid language plpgsql set search_path = '' as $$
declare target uuid := private.need(o.data, 'cash_register_id')::uuid;
begin
  perform private.found_or_fail(exists (select 1 from public.cash_registers where business_id = o.business_id and id = target), 'Turno de caja');
  return target;
end $$;

create function private.order_paid(p_order_id uuid) returns bigint language sql stable set search_path = '' as $$
  select (coalesce(sum(p.amount), 0) - coalesce(sum((select sum(r.amount) from public.refunds r
    where r.payment_id = p.id and r.status <> 'duplicate')), 0))::bigint
  from public.payments p where p.order_id = p_order_id and p.status <> 'duplicate'
$$;

create function private.op_payment_create(o public.operations) returns void language plpgsql set search_path = '' as $$
declare register uuid := private.register(o); method text := private.need(o.data, 'method');
  amount bigint := private.need(o.data, 'amount')::bigint; received bigint; status text := 'valid';
  account public.accounts; target public.orders;
begin
  if method <> 'efectivo' and not exists (select 1 from public.businesses where id = o.business_id and method = any (payment_methods)) then
    raise exception 'El negocio no tiene activo ese medio de pago';
  end if;
  received := case when method = 'efectivo' then coalesce((o.data ->> 'received')::bigint, amount) else amount end;
  if o.data ->> 'order_id' is not null then
    select * into target from public.orders where business_id = o.business_id and id = (o.data ->> 'order_id')::uuid;
    perform private.found_or_fail(found, 'Encargo');
    if amount + private.order_paid(target.id) > target.total then
      raise exception 'El cobro supera el total del encargo';
    end if;
  else
    select * into account from public.accounts where business_id = o.business_id and id = (o.data ->> 'account_id')::uuid;
    perform private.found_or_fail(found, 'Cuenta');
    if account.status <> 'open' then
      -- The money was received: keep it until someone says whether it was a duplicate.
      status := 'review';
    else
      if amount <> private.account_total(account.id) then raise exception 'El total de la cuenta es otro'; end if;
      if account.cash_entry_mode = 'exact' and received <> amount then raise exception 'Este negocio cobra con efectivo exacto'; end if;
      update public.accounts set status = 'paid' where id = account.id;
      update public.account_items set charged_quantity = coalesce(quantity, 1) - cancelled_quantity where account_id = account.id;
    end if;
  end if;
  insert into public.payments (id, business_id, operation_id, account_id, order_id, cash_register_id, method, amount, received, reference, status)
  values (o.id, o.business_id, o.id, account.id, target.id, register, method, amount, received, coalesce(trim(o.data ->> 'reference'), ''), status);
end $$;

create function private.op_payment_correct(o public.operations) returns void language plpgsql set search_path = '' as $$
begin
  perform private.need(o.data, 'reason');
  update public.payments set received = private.need(o.data, 'received')::bigint
    where business_id = o.business_id and id = (o.data ->> 'payment_id')::uuid and method = 'efectivo';
  perform private.found_or_fail(found, 'Cobro en efectivo');
end $$;

create function private.op_payment_review(o public.operations) returns void language plpgsql set search_path = '' as $$
declare outcome text := private.need(o.data, 'outcome');
begin
  perform private.need(o.data, 'reason');
  if outcome not in ('duplicate', 'collected') then raise exception 'Resolución inválida'; end if;
  update public.payments set status = case outcome when 'duplicate' then 'duplicate' else 'valid' end
    where business_id = o.business_id and id = (o.data ->> 'payment_id')::uuid and status = 'review';
  perform private.found_or_fail(found, 'Cobro por revisar');
end $$;

create function private.op_refund_create(o public.operations) returns void language plpgsql set search_path = '' as $$
declare register uuid := private.register(o); mode text; payment public.payments; item public.account_items;
  amount bigint := private.need(o.data, 'amount')::bigint; remaining bigint; quantity integer := (o.data ->> 'quantity')::integer;
  excess boolean;
begin
  select refund_mode into mode from public.businesses where id = o.business_id;
  if mode = 'disabled' then raise exception 'Los reembolsos están deshabilitados'; end if;
  select * into payment from public.payments where business_id = o.business_id and id = (o.data ->> 'payment_id')::uuid and status = 'valid';
  perform private.found_or_fail(found, 'Cobro');
  remaining := payment.amount - coalesce((select sum(r.amount) from public.refunds r where r.payment_id = payment.id and r.status <> 'duplicate'), 0);
  if amount > payment.amount then raise exception 'El reembolso supera el cobro'; end if;
  if o.data ->> 'account_item_id' is null then
    if quantity is not null then raise exception 'Falta el producto'; end if;
    if amount < remaining then raise exception 'Reembolsa el saldo completo'; end if;
    excess := amount > remaining;
  else
    if mode <> 'total_and_items' then raise exception 'Solo se permite reembolsar el total'; end if;
    select * into item from public.account_items where business_id = o.business_id
      and id = (o.data ->> 'account_item_id')::uuid and account_id = payment.account_id;
    perform private.found_or_fail(found, 'Producto del cobro');
    if (item.quantity is null) <> (quantity is null) or amount is distinct from coalesce(item.price * quantity, item.amount) then
      raise exception 'El importe no corresponde al producto';
    end if;
    excess := amount > remaining or coalesce(quantity, 1) + coalesce((select sum(coalesce(r.quantity, 1)) from public.refunds r
      where r.account_item_id = item.id and r.status <> 'duplicate'), 0) > item.charged_quantity;
  end if;
  insert into public.refunds (id, business_id, operation_id, payment_id, cash_register_id, account_item_id, quantity, amount, reason, status)
  values (o.id, o.business_id, o.id, payment.id, register, item.id, quantity, amount, private.need(o.data, 'reason'),
    case when excess then 'review' else 'valid' end);
end $$;

create function private.op_refund_review(o public.operations) returns void language plpgsql set search_path = '' as $$
declare outcome text := private.need(o.data, 'outcome');
begin
  perform private.need(o.data, 'reason');
  if outcome not in ('duplicate', 'returned') then raise exception 'Resolución inválida'; end if;
  update public.refunds set status = case outcome when 'duplicate' then 'duplicate' else 'valid' end
    where business_id = o.business_id and id = (o.data ->> 'refund_id')::uuid and status = 'review';
  perform private.found_or_fail(found, 'Reembolso por revisar');
end $$;

create function private.op_cash_open(o public.operations) returns void language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.cash_registers where business_id = o.business_id and closing_operation_id is null) then
    raise exception 'Ya hay un turno de caja abierto';
  end if;
  insert into public.cash_registers (id, business_id, operation_id, opening_amount)
  values (o.id, o.business_id, o.id, private.need(o.data, 'opening_amount')::bigint);
end $$;

create function private.op_cash_close(o public.operations) returns void language plpgsql set search_path = '' as $$
begin
  update public.cash_registers set counted_amount = private.need(o.data, 'counted_amount')::bigint, closing_operation_id = o.id
    where business_id = o.business_id and id = private.register(o) and closing_operation_id is null;
  perform private.found_or_fail(found, 'Turno de caja abierto');
end $$;

create function private.op_cash_movement(o public.operations) returns void language plpgsql set search_path = '' as $$
begin
  insert into public.cash_movements (id, business_id, operation_id, cash_register_id, direction, amount, reason)
  values (o.id, o.business_id, o.id, private.register(o), private.need(o.data, 'direction'),
    private.need(o.data, 'amount')::bigint, private.need(o.data, 'reason'));
end $$;

create function private.op_expense_create(o public.operations) returns void language plpgsql set search_path = '' as $$
declare register uuid;
begin
  if o.data ->> 'cash_register_id' is not null then
    register := private.register(o);
    perform private.require(o, 'payments.write');
  end if;
  insert into public.expenses (id, business_id, operation_id, amount, description, receipt_path, cash_register_id)
  values (o.id, o.business_id, o.id, private.need(o.data, 'amount')::bigint, private.need(o.data, 'description'),
    o.data ->> 'receipt_path', register);
end $$;

-- Expected cash is always derived, so a late charge changes it and never the count.
create view public.cash_register_balances with (security_invoker = true) as
select id, business_id, counted_amount, expected_amount, counted_amount - expected_amount as difference
from (
  select r.id, r.business_id, r.counted_amount, (r.opening_amount
    + coalesce((select sum(p.amount) from public.payments p
        where p.cash_register_id = r.id and p.method = 'efectivo' and p.status <> 'duplicate'), 0)
    - coalesce((select sum(f.amount) from public.refunds f join public.payments p on p.id = f.payment_id and p.method = 'efectivo'
        where f.cash_register_id = r.id and f.status <> 'duplicate'), 0)
    + coalesce((select sum(case m.direction when 'in' then m.amount else -m.amount end) from public.cash_movements m where m.cash_register_id = r.id), 0)
    - coalesce((select sum(e.amount) from public.expenses e where e.cash_register_id = r.id), 0))::bigint as expected_amount
  from public.cash_registers r
) balances;
revoke all on public.cash_register_balances from anon, authenticated;
grant select on public.cash_register_balances to authenticated;

---------------------------------------------------------------------------
-- Inventory and recipes
---------------------------------------------------------------------------

create function private.convert(quantity numeric, from_unit text, to_unit text) returns numeric language sql immutable as $$
  select case
    when from_unit = to_unit then quantity
    when from_unit in ('mg','g','kg') and to_unit in ('mg','g','kg') then
      quantity * case from_unit when 'mg' then 0.001 when 'g' then 1 else 1000 end / case to_unit when 'mg' then 0.001 when 'g' then 1 else 1000 end
    when from_unit in ('ml','l') and to_unit in ('ml','l') then
      quantity * case from_unit when 'ml' then 1 else 1000 end / case to_unit when 'ml' then 1 else 1000 end
  end
$$;

create function private.move_stock(o public.operations, item uuid, type text, quantity numeric, account_item uuid default null)
returns void language sql set search_path = '' as $$
  insert into public.inventory_movements (business_id, operation_id, inventory_item_id, type, quantity, account_item_id, reason)
  values (o.business_id, o.id, item, type, quantity, account_item, o.data ->> 'reason')
$$;

-- Delivering a product takes either its own stock or the ingredients of its recipe. Stock may go negative.
create function private.consume(o public.operations, p_product uuid, units integer, account_item uuid default null)
returns void language plpgsql set search_path = '' as $$
declare finished uuid;
begin
  if not exists (select 1 from public.businesses where id = o.business_id and 'inventario' = any (modules)) then return; end if;
  select id into finished from public.inventory_items where product_id = p_product and active;
  if found then
    perform private.move_stock(o, finished, 'consumption', -units, account_item);
    return;
  end if;
  perform private.move_stock(o, i.id, 'consumption', -round(private.convert(g.quantity, g.unit, i.unit) * units / r.yield_quantity, 6), account_item)
    from public.products p
    join public.recipes r on r.id = p.recipe_id and r.version = coalesce(
      (select max(v.version) from public.recipes v join public.operations saved on saved.id = v.operation_id
        where v.id = p.recipe_id and saved.recorded_at <= o.recorded_at), p.recipe_version)
    join public.recipe_ingredients g on g.recipe_id = r.id and g.version = r.version
    join public.inventory_items i on i.id = g.inventory_item_id
    where p.id = p_product;
end $$;

-- A recipe that drives consumption must say how many units it yields and resolve every ingredient.
create function private.check_consumable(p_recipe uuid, p_version integer) returns void language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.recipes where id = p_recipe and version = p_version and yield_unit = 'unit') then
    raise exception 'La receta debe declarar cuántas unidades produce';
  end if;
  if not exists (select 1 from public.recipe_ingredients where recipe_id = p_recipe and version = p_version)
    or exists (select 1 from public.recipe_ingredients g left join public.inventory_items i on i.id = g.inventory_item_id
      where g.recipe_id = p_recipe and g.version = p_version
        and (i.active is not true or i.kind <> 'ingredient' or private.convert(g.quantity, g.unit, i.unit) is null)) then
    raise exception 'Cada ingrediente debe tener una equivalencia compatible en Inventario';
  end if;
end $$;

create function private.op_recipe_save(o public.operations) returns void language plpgsql set search_path = '' as $$
declare target uuid := coalesce((o.data ->> 'recipe_id')::uuid, o.id); next_version integer;
begin
  select coalesce(max(version), 0) + 1 into next_version from public.recipes where business_id = o.business_id and id = target;
  if o.data ->> 'recipe_id' is not null and next_version = 1 then raise exception 'Receta no encontrada'; end if;
  insert into public.recipes (id, version, business_id, operation_id, name, description, yield_quantity, yield_unit)
  values (target, next_version, o.business_id, o.id, private.need(o.data, 'name'), coalesce(o.data ->> 'description', ''),
    (o.data ->> 'yield_quantity')::numeric, o.data ->> 'yield_unit');
  insert into public.recipe_ingredients (business_id, recipe_id, version, position, name, quantity, unit, inventory_item_id)
  select o.business_id, target, next_version, g.position - 1, private.need(g.value, 'name'), private.need(g.value, 'quantity')::numeric,
    private.need(g.value, 'unit'), (g.value ->> 'inventory_item_id')::uuid
  from jsonb_array_elements(o.data -> 'ingredients') with ordinality g(value, position);
  if exists (select 1 from public.products where recipe_id = target) then
    perform private.check_consumable(target, next_version);
    update public.products set recipe_version = next_version where recipe_id = target;
  end if;
end $$;

create function private.op_product_recipe(o public.operations) returns void language plpgsql set search_path = '' as $$
declare product public.products; target uuid := (o.data ->> 'recipe_id')::uuid; latest integer;
begin
  select * into product from public.products where business_id = o.business_id and id = (o.data ->> 'product_id')::uuid;
  perform private.found_or_fail(found, 'Producto');
  if target is not null then
    if product.sale_mode <> 'quantity' then raise exception 'Una receta solo se vincula a productos vendidos por cantidad'; end if;
    if exists (select 1 from public.inventory_items where product_id = product.id and active) then
      raise exception 'El producto ya controla sus propias existencias';
    end if;
    select max(version) into latest from public.recipes where business_id = o.business_id and id = target;
    perform private.check_consumable(target, latest);
  end if;
  update public.products set recipe_id = target, recipe_version = latest where id = product.id;
end $$;

create function private.op_inventory_item(o public.operations) returns void language plpgsql set search_path = '' as $$
declare target uuid := (o.data ->> 'inventory_item_id')::uuid; product uuid := (o.data ->> 'product_id')::uuid;
  active boolean := coalesce((o.data ->> 'active')::boolean, true);
begin
  if target is null then
    insert into public.inventory_items (id, business_id, operation_id, name, kind, unit, product_id, active)
    values (o.id, o.business_id, o.id, private.need(o.data, 'name'), private.need(o.data, 'kind'), private.need(o.data, 'unit'), product, active)
    returning id into target;
  else
    update public.inventory_items i set name = private.need(o.data, 'name'), active = op_inventory_item.active
      where i.business_id = o.business_id and i.id = target;
    perform private.found_or_fail(found, 'Artículo');
  end if;
  if exists (select 1 from public.inventory_items i join public.products p on p.id = i.product_id
    where i.id = target and i.active and (p.sale_mode <> 'quantity' or p.recipe_id is not null)) then
    raise exception 'Solo controla existencias un producto vendido por cantidad y sin receta';
  end if;
end $$;

create function private.op_inventory_entry(o public.operations) returns void language plpgsql set search_path = '' as $$
declare item public.inventory_items; type text := private.need(o.data, 'type'); packages integer := (o.data ->> 'package_quantity')::integer;
  content numeric; total numeric; expense uuid := (o.data ->> 'expense_id')::uuid;
begin
  if type not in ('purchase', 'entry') then raise exception 'Tipo de entrada inválido'; end if;
  select * into item from public.inventory_items where business_id = o.business_id and id = (o.data ->> 'inventory_item_id')::uuid and active;
  perform private.found_or_fail(found, 'Artículo activo');
  content := private.convert(private.need(o.data, case when packages is null then 'quantity' else 'package_content' end)::numeric,
    coalesce(o.data ->> 'unit', item.unit), item.unit);
  total := content * coalesce(packages, 1);
  if total is null or total <= 0 then raise exception 'Cantidad o unidad inválida'; end if;
  if expense is not null then perform private.require(o, 'expenses.write', 'gastos'); end if;
  insert into public.inventory_movements (id, business_id, operation_id, inventory_item_id, type, quantity, cost, package_quantity, package_content, expense_id)
  values (o.id, o.business_id, o.id, item.id, type, total, (o.data ->> 'cost')::bigint, packages,
    case when packages is not null then content end, expense);
end $$;

create function private.op_expense_link(o public.operations) returns void language plpgsql set search_path = '' as $$
begin
  perform private.require(o, 'inventory.write', 'inventario');
  update public.inventory_movements set expense_id = private.need(o.data, 'expense_id')::uuid
    where business_id = o.business_id and id = (o.data ->> 'inventory_movement_id')::uuid
      and type in ('purchase', 'entry') and expense_id is null;
  perform private.found_or_fail(found, 'Entrada sin gasto');
end $$;

create function private.op_inventory_adjust(o public.operations) returns void language plpgsql set search_path = '' as $$
declare item public.inventory_items; type text := private.need(o.data, 'type'); quantity numeric := private.need(o.data, 'quantity')::numeric;
  source public.account_items;
begin
  perform private.need(o.data, 'reason');
  select * into item from public.inventory_items where business_id = o.business_id and id = (o.data ->> 'inventory_item_id')::uuid and active;
  perform private.found_or_fail(found, 'Artículo activo');
  if quantity < 0 or (quantity = 0 and type <> 'count') or (item.unit = 'unit' and quantity <> trunc(quantity)) then
    raise exception 'Cantidad inválida';
  end if;
  if type = 'loss' then
    perform private.move_stock(o, item.id, type, -quantity);
  elsif type = 'count' then
    perform private.move_stock(o, item.id, type, quantity
      - coalesce((select sum(m.quantity) from public.inventory_movements m where m.inventory_item_id = item.id), 0));
  elsif type = 'return' then
    -- Only a finished product that came back fit for sale returns to stock.
    select * into source from public.account_items where business_id = o.business_id
      and id = (o.data ->> 'account_item_id')::uuid and product_id = item.product_id;
    perform private.found_or_fail(found, 'Producto entregado');
    if quantity > source.delivered_quantity - coalesce((select sum(m.quantity) from public.inventory_movements m
        where m.account_item_id = source.id and m.type = 'return'), 0) then
      raise exception 'La devolución supera lo entregado';
    end if;
    perform private.move_stock(o, item.id, type, quantity, source.id);
  else
    raise exception 'Tipo de ajuste inválido';
  end if;
end $$;

---------------------------------------------------------------------------
-- Orders and notes
---------------------------------------------------------------------------

create function private.op_order_create(o public.operations) returns void language plpgsql set search_path = '' as $$
declare line record; product public.products; lines jsonb := '[]'; total bigint := 0; price bigint;
  business public.businesses; due date := private.need(o.data, 'due_date')::date; at_time time := private.need(o.data, 'due_time')::time;
begin
  select * into business from public.businesses where id = o.business_id;
  -- Compared with the moment it was taken, not with the moment it syncs.
  if due + at_time <= o.recorded_at at time zone business.time_zone then raise exception 'La hora de entrega ya pasó'; end if;
  for line in select * from jsonb_to_recordset(o.data -> 'products') as l(product_id uuid, quantity integer, price bigint, name text) loop
    select * into product from public.products where business_id = o.business_id and id = line.product_id and active and sale_mode = 'quantity';
    if not found or line.quantity is null or line.quantity not between 1 and 999 then raise exception 'Productos inválidos'; end if;
    price := private.recorded(product, 'price', line.price::text, product.price::text, o.recorded_at)::bigint;
    total := total + price * line.quantity;
    lines := lines || jsonb_build_object('product_id', product.id, 'name', private.recorded(product, 'name', trim(line.name), product.name, o.recorded_at), 'quantity', line.quantity, 'price', price);
  end loop;
  insert into public.orders (id, business_id, operation_id, number, customer_name, phone, due_date, due_time, note, products, total)
  values (o.id, o.business_id, o.id, (select coalesce(max(number), 0) + 1 from public.orders where business_id = o.business_id),
    private.need(o.data, 'customer_name'), coalesce(trim(o.data ->> 'phone'), ''), due, at_time, coalesce(trim(o.data ->> 'note'), ''), lines, total);
end $$;

create function private.op_order_deliver(o public.operations) returns void language plpgsql set search_path = '' as $$
declare target public.orders;
begin
  select * into target from public.orders where business_id = o.business_id and id = (o.data ->> 'order_id')::uuid and status = 'pending';
  perform private.found_or_fail(found, 'Encargo pendiente');
  if private.order_paid(target.id) < target.total then
    raise exception 'Cobra el saldo antes de entregar';
  end if;
  update public.orders set status = 'delivered' where id = target.id;
  perform private.consume(o, l.product_id, l.quantity)
    from jsonb_to_recordset(target.products) as l(product_id uuid, quantity integer);
end $$;

create function private.op_note_create(o public.operations) returns void language plpgsql set search_path = '' as $$
begin
  insert into public.notes (id, business_id, operation_id, name, text)
  values (o.id, o.business_id, o.id, private.need(o.data, 'name'), private.need(o.data, 'text'));
end $$;

---------------------------------------------------------------------------
-- Access
---------------------------------------------------------------------------

-- True when the signed-in user belongs to the business and, if asked, holds one of the permissions.
create function private.can_read(p_business_id uuid, variadic p_permissions text[] default '{}') returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where business_id = p_business_id and user_id = auth.uid()
    and (cardinality(p_permissions) = 0 or permissions && p_permissions))
$$;

create function private.member_id(p_business_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.members where business_id = p_business_id and user_id = auth.uid()
$$;

do $$
declare r record;
begin
  for r in select * from (values
    ('businesses', 'private.can_read(id)'),
    ('members', 'user_id = (select auth.uid()) or private.can_read(business_id, ''members.write'')'),
    -- A sale's operation carries its date and author: whoever reads the row it wrote may read it.
    ('operations', 'member_id = private.member_id(business_id)
      or (type ~ ''^(account|item)[.]'' and private.can_read(business_id))
      or (type ~ ''^payment[.]'' and private.can_read(business_id, ''payments.write'', ''payments.review'', ''cash_registers.write'', ''orders.write''))
      or (type ~ ''^(refund|cash)[.]'' and private.can_read(business_id, ''payments.write'', ''payments.review'', ''cash_registers.write''))
      or (private.can_read(business_id, ''businesses.write'', ''payments.review'')
        and (type <> ''inventory.entry'' or private.can_read(business_id, ''costs.read'', ''inventory.write'')))'),
    ('products', 'private.can_read(business_id)'),
    ('tables', 'private.can_read(business_id)'),
    ('accounts', 'private.can_read(business_id)'),
    ('account_items', 'private.can_read(business_id)'),
    ('orders', 'private.can_read(business_id, ''orders.write'', ''payments.write'', ''payments.review'')'),
    ('payments', 'private.can_read(business_id, ''payments.write'', ''payments.review'', ''cash_registers.write'', ''orders.write'')'),
    ('refunds', 'private.can_read(business_id, ''payments.write'', ''payments.review'', ''cash_registers.write'')'),
    ('cash_registers', 'private.can_read(business_id, ''payments.write'', ''payments.review'', ''cash_registers.write'')'),
    ('cash_movements', 'private.can_read(business_id, ''payments.write'', ''payments.review'', ''cash_registers.write'')'),
    ('expenses', 'private.can_read(business_id, ''expenses.write'', ''payments.write'', ''payments.review'', ''cash_registers.write'')'),
    ('inventory_items', 'private.can_read(business_id)'),
    ('inventory_movements', 'private.can_read(business_id, ''costs.read'', ''inventory.write'')'),
    ('notes', 'private.can_read(business_id, ''notes.write'')'),
    ('recipes', 'private.can_read(business_id, ''notes.write'', ''inventory.write'', ''costs.read'')'),
    ('recipe_ingredients', 'private.can_read(business_id, ''notes.write'', ''inventory.write'', ''costs.read'')')
  ) p(name, rule) loop
    execute format('alter table public.%I enable row level security', r.name);
    execute format('create policy read on public.%I for select to authenticated using (%s)', r.name, r.rule);
    execute format('revoke all on public.%I from anon, authenticated', r.name);
    execute format('grant select on public.%I to authenticated', r.name);
  end loop;
end $$;

revoke all on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on function private.can_read(uuid, text[]), private.member_id(uuid) to authenticated;
revoke all on all functions in schema public from public, anon;
grant execute on function public.create_business(text, text), public.enter_business(text),
  public.apply_operation(uuid, uuid, text, jsonb, timestamptz) to authenticated;

-- Who did each thing: runs as the owner to pass the members policy, and shows nothing but the name.
create view public.member_names with (security_barrier = true) as
select id, business_id, name from public.members where private.can_read(business_id);
-- A simple view accepts writes, and these would skip row security: only reading is granted.
revoke all on public.member_names from anon, authenticated;
grant select on public.member_names to authenticated;

-- Files: private, one path per business and operation.
insert into storage.buckets (id, name, public, file_size_limit)
values ('business-files', 'business-files', false, 5242880) on conflict (id) do nothing;

drop policy if exists business_files_read on storage.objects;
drop policy if exists business_files_write on storage.objects;
drop policy if exists business_files_update on storage.objects;
create policy business_files_read on storage.objects for select to authenticated using (
  bucket_id = 'business-files' and exists (select 1 from public.members m
    where m.business_id::text = (storage.foldername(objects.name))[1] and m.user_id = (select auth.uid())));
create policy business_files_write on storage.objects for insert to authenticated with check (
  bucket_id = 'business-files' and exists (select 1 from public.members m
    where m.business_id::text = (storage.foldername(objects.name))[1] and m.user_id = (select auth.uid()) and 'expenses.write' = any (m.permissions)));
create policy business_files_update on storage.objects for update to authenticated using (
  bucket_id = 'business-files' and exists (select 1 from public.members m
    where m.business_id::text = (storage.foldername(objects.name))[1] and m.user_id = (select auth.uid()) and 'expenses.write' = any (m.permissions)));
