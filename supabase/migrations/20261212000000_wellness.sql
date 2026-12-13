create table public.wellness_records (
 owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check(kind in ('family','workflow')),
 version integer not null default 1 check(version > 0),
 body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=1048576),
 primary key(owner,kind)
);
alter table public.wellness_records enable row level security;
revoke all on public.wellness_records from public,anon,authenticated;
grant select,insert,update on public.wellness_records to authenticated;
create policy own_records on public.wellness_records for all to authenticated
 using(owner=(select auth.uid())) with check(owner=(select auth.uid()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('wellness-docs','wellness-docs',false,10485760,array['application/pdf','image/jpeg','image/png']);
create policy read_own_docs on storage.objects for select to authenticated
 using(bucket_id='wellness-docs' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy add_own_docs on storage.objects for insert to authenticated
 with check(bucket_id='wellness-docs' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy remove_own_docs on storage.objects for delete to authenticated
 using(bucket_id='wellness-docs' and (storage.foldername(name))[1]=(select auth.uid())::text);
