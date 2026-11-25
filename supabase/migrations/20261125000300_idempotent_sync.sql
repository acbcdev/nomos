alter table public.test_operations drop constraint test_operations_body_check;
alter table public.test_operations add constraint test_operations_body_check check (
  jsonb_typeof(body) = 'object' and body ? 'label'
  and body - 'label' - 'attachmentPath' = '{}'::jsonb
  and jsonb_typeof(body -> 'label') = 'string'
  and char_length(body ->> 'label') between 1 and 200
  and (
    not (body ? 'attachmentPath')
    or body ->> 'attachmentPath' = business_id::text || '/' || operation_id::text
  )
);

create or replace function public.create_test_operation(p_operation_id uuid, p_business_id uuid, p_body jsonb)
returns public.test_operations language plpgsql security definer set search_path = '' as $$
declare
  existing public.test_operations;
  created public.test_operations;
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id and m.user_id = auth.uid() and m.can_write
  ) then
    raise exception 'Write permission required' using errcode = '42501';
  end if;

  select * into existing from public.test_operations where operation_id = p_operation_id for update;
  if found then
    if existing.business_id = p_business_id and existing.body = p_body and existing.author_id = auth.uid() then
      return existing;
    end if;
    raise exception 'Operation identifier already used' using errcode = '23505';
  end if;

  insert into public.test_operations(operation_id, business_id, body, author_id)
    values (p_operation_id, p_business_id, p_body, auth.uid()) returning * into created;
  return created;
end;
$$;

create policy business_files_update on storage.objects for update to authenticated
  using (bucket_id = 'business-files' and exists (
    select 1 from public.business_members m
    where m.business_id::text = (storage.foldername(name))[1]
      and m.user_id = (select auth.uid()) and m.can_write
  ))
  with check (bucket_id = 'business-files' and exists (
    select 1 from public.business_members m
    where m.business_id::text = (storage.foldername(name))[1]
      and m.user_id = (select auth.uid()) and m.can_write
  ));
