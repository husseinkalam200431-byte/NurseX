-- =====================================================================
-- NurseX — storage buckets and policies
--   certificates : PRIVATE. Path = <nurse_profile_id>/<file>. Owner (nurse or managing agency) + admin only.
--   avatars      : public images. Path = <auth user id>/<file>. Users write only to their own folder.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('certificates', 'certificates', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  ('avatars',      'avatars',      true,  2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Certificate files: the first path segment must be a nurse profile the caller owns.
create or replace function public.cert_path_nurse(p_name text)
returns uuid language sql immutable as $$
  select case when (string_to_array(p_name, '/'))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then ((string_to_array(p_name, '/'))[1])::uuid end
$$;

create policy cert_files_select on storage.objects for select to authenticated
  using (bucket_id = 'certificates' and (public.owns_nurse(public.cert_path_nurse(name)) or public.is_admin()));
create policy cert_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'certificates' and public.owns_nurse(public.cert_path_nurse(name)));
create policy cert_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'certificates' and (public.owns_nurse(public.cert_path_nurse(name)) or public.is_admin()));

-- Avatars / logos
create policy avatar_read on storage.objects for select using (bucket_id = 'avatars');
create policy avatar_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (string_to_array(name, '/'))[1] = auth.uid()::text);
create policy avatar_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (string_to_array(name, '/'))[1] = auth.uid()::text);
create policy avatar_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (string_to_array(name, '/'))[1] = auth.uid()::text);
