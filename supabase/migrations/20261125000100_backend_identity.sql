-- Only the synthetic backend viability path; product configuration belongs to ticket 07.
create table public.test_businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  created_by uuid not null references auth.users(id)
);
create table public.business_members (
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  can_write boolean not null default false,
  primary key (business_id, user_id)
);
create table public.test_operations (
  operation_id uuid primary key,
  business_id uuid not null references public.test_businesses(id),
  body jsonb not null check (
    jsonb_typeof(body) = 'object' and body ? 'label'
    and body - 'label' = '{}'::jsonb
    and jsonb_typeof(body -> 'label') = 'string'
    and char_length(body ->> 'label') between 1 and 200
  ),
  author_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.test_businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.test_operations enable row level security;

revoke all on public.test_businesses, public.business_members, public.test_operations from anon, authenticated;
grant select on public.test_businesses, public.business_members, public.test_operations to authenticated;
grant insert (operation_id, business_id, body) on public.test_operations to authenticated;

create policy members_read_self on public.business_members for select to authenticated
  using (user_id = (select auth.uid()));
create policy businesses_read_member on public.test_businesses for select to authenticated
  using (exists (select 1 from public.business_members m where m.business_id = id and m.user_id = (select auth.uid())));
create policy operations_read_member on public.test_operations for select to authenticated
  using (exists (select 1 from public.business_members m where m.business_id = test_operations.business_id and m.user_id = (select auth.uid())));
create policy operations_write_member on public.test_operations for insert to authenticated
  with check (author_id = (select auth.uid()) and exists (
    select 1 from public.business_members m where m.business_id = test_operations.business_id
      and m.user_id = (select auth.uid()) and m.can_write
  ));

-- Sole definer operation: bootstrap only the caller's own business and membership.
create function public.create_test_business(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare business_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  insert into public.test_businesses(name, created_by) values (p_name, auth.uid()) returning id into business_id;
  insert into public.business_members(business_id, user_id, can_write) values (business_id, auth.uid(), true);
  return business_id;
end;
$$;
revoke all on function public.create_test_business(text) from public, anon;
grant execute on function public.create_test_business(text) to authenticated;

-- Invoker preserves grants, RLS, author attribution and SQL constraints even without Zod.
create function public.create_test_operation(p_operation_id uuid, p_business_id uuid, p_body jsonb)
returns public.test_operations language sql security invoker set search_path = '' as $$
  insert into public.test_operations(operation_id, business_id, body)
    values (p_operation_id, p_business_id, p_body) returning *;
$$;
revoke all on function public.create_test_operation(uuid, uuid, jsonb) from public, anon;
grant execute on function public.create_test_operation(uuid, uuid, jsonb) to authenticated;
