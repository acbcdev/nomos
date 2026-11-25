insert into storage.buckets(id, name, public, file_size_limit)
  values ('business-files', 'business-files', false, 5242880);

create policy business_files_read on storage.objects for select to authenticated
  using (bucket_id = 'business-files' and exists (
    select 1 from public.business_members m
    where m.business_id::text = (storage.foldername(name))[1]
      and m.user_id = (select auth.uid())
  ));
create policy business_files_write on storage.objects for insert to authenticated
  with check (bucket_id = 'business-files' and exists (
    select 1 from public.business_members m
    where m.business_id::text = (storage.foldername(name))[1]
      and m.user_id = (select auth.uid()) and m.can_write
  ));
