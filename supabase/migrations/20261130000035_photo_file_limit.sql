-- 0035 A student keeps at most 3 photo files (owner request 30 Nov 2026, from the audit).
--
-- The rule "Students add their own photo" let a signed-in student upload any number of 512 KB files
-- into their own folder by calling storage directly (the site itself keeps one). On the free plan
-- (1 GB) a few scripts could fill the storage. Now an upload is refused while the folder already
-- holds 3 files. Saving a photo on the site needs 2 for a moment (new one in, old one out).

-- How many photo files the signed-in student has. Counts with the definer's rights, for the caller only.
create or replace function private.my_photo_file_count()
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  n integer := 0;
begin
  if (select auth.uid()) is null or to_regclass('storage.objects') is null then
    return 0;
  end if;
  execute 'select count(*) from storage.objects where bucket_id = ''avatars'' and name like $1'
    into n using (select auth.uid())::text || '/%';
  return n;
end;
$$;

revoke all on function private.my_photo_file_count() from public, anon, authenticated;
grant execute on function private.my_photo_file_count() to authenticated;

do $do$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    -- The rule from 0020 gets one more condition (changed in place, never dropped, so uploads are never open in between).
    execute $p$alter policy "Students add their own photo" on storage.objects
      with check (
        bucket_id = 'avatars'
        and (storage.foldername(name))[1] = (select auth.uid())::text
        and (select private.my_photo_file_count()) < 3
      )$p$;
  end if;
end
$do$;
