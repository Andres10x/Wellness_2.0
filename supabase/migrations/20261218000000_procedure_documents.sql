insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('procedure-documents', 'procedure-documents', false, 5242880,
        array['application/pdf','image/jpeg','image/png']);

create policy procedure_document_read on storage.objects for select to authenticated
  using (bucket_id = 'procedure-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy procedure_document_add on storage.objects for insert to authenticated
  with check (bucket_id = 'procedure-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy procedure_document_remove on storage.objects for delete to authenticated
  using (bucket_id = 'procedure-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
