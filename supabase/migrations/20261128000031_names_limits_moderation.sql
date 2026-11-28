-- 0031 Safety (owner request 28 Nov 2026):
-- 1. Every name is unique (no two students share one, capital letters don't matter), and names that
--    pretend to be staff ("Admin", "Support", "QuantumTest"...) aren't allowed.
--    New accounts pick a free name by themselves ("Ali Valiyev 2").
-- 2. A student can start at most 20 practices and 10 tests per hour (stops scripts from filling the
--    database; the busiest real student so far started 8 in an hour). Deleted attempts still count.
-- 3. Moderation: the admin can reset a student's name, remove a bio or remove a photo. Every action
--    is written to private.moderation_log.

-- 1. Names ---------------------------------------------------------------------------------------
create function private.reserved_name(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select lower(regexp_replace(coalesce(p_name, ''), '[^a-zA-Z]', '', 'g'))
    in ('admin', 'administrator', 'moderator', 'mod', 'support', 'staff', 'owner', 'system', 'root', 'quantumtest');
$$;

alter table public.profiles
  add constraint profiles_display_name_trimmed check (display_name is null or display_name = btrim(display_name)),
  add constraint profiles_display_name_reserved check (display_name is null or not private.reserved_name(display_name));
create unique index profiles_display_name_unique on public.profiles (lower(display_name)) where display_name is not null;

-- New accounts: the Google name (or the email's first part), tidied; if it's taken, add a number.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base text := left(btrim(regexp_replace(
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1), ''),
    '\s+', ' ', 'g')), 34);
  v_name text;
  v_n int := 1;
begin
  if v_base = '' or private.reserved_name(v_base) then
    v_base := 'Student';
  end if;
  v_name := v_base;
  loop
    begin
      insert into public.profiles (id, display_name) values (new.id, v_name);
      return new;
    exception when unique_violation then
      v_n := v_n + 1;
      v_name := case when v_n > 50 then 'Student ' || left(replace(new.id::text, '-', ''), 8) else v_base || ' ' || v_n end;
    end;
  end loop;
end;
$$;

-- 2. Hourly limits on new practices and tests -------------------------------------------------------
create function private.limit_new_attempts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_timed boolean := new.mode = 'timed';
  v_recent int;
begin
  if exists (select 1 from public.profiles p where p.id = new.user_id and p.role = 'admin') then
    return new;
  end if;
  select count(*) into v_recent
  from public.attempts a
  where a.user_id = new.user_id
    and a.started_at > now() - interval '1 hour'
    and (a.mode = 'timed') = v_timed;
  if v_timed and v_recent >= 10 then
    raise exception 'That’s 10 tests in an hour. Take a break and try again later.' using errcode = 'P0020';
  end if;
  if not v_timed and v_recent >= 20 then
    raise exception 'That’s 20 practices in an hour. Take a break and try again later.' using errcode = 'P0020';
  end if;
  return new;
end;
$$;
revoke all on function private.limit_new_attempts() from public, anon, authenticated;

create trigger attempts_hourly_limit
  before insert on public.attempts
  for each row execute function private.limit_new_attempts();

-- 3. Moderation ------------------------------------------------------------------------------------
create table private.moderation_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  admin_id uuid,
  student_id uuid not null,
  action text not null,
  old_value text
);
alter table private.moderation_log enable row level security;

-- p_action: 'name' (back to a plain "Student 1a2b3c"), 'bio' (removed) or 'photo' (removed).
-- Returns the new name and, for a photo, its old path so the website can delete the file too.
create function public.admin_moderate_profile(p_user uuid, p_action text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
  v_name text;
  v_n int := 1;
begin
  if not private.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if p_action not in ('name', 'bio', 'photo') then
    raise exception 'Unknown action' using errcode = '22023';
  end if;
  select * into v_profile from public.profiles where id = p_user for update;
  if not found then
    raise exception 'No such student' using errcode = 'P0002';
  end if;
  if v_profile.role = 'admin' then
    raise exception 'Admins can’t be moderated' using errcode = '42501';
  end if;

  if p_action = 'name' then
    v_name := 'Student ' || left(replace(p_user::text, '-', ''), 6);
    while exists (select 1 from public.profiles where lower(display_name) = lower(v_name) and id <> p_user) loop
      v_n := v_n + 1;
      v_name := 'Student ' || left(replace(p_user::text, '-', ''), 6) || ' ' || v_n;
    end loop;
    update public.profiles set display_name = v_name where id = p_user;
    insert into private.moderation_log (admin_id, student_id, action, old_value) values ((select auth.uid()), p_user, 'name', v_profile.display_name);
  elsif p_action = 'bio' then
    update public.profiles set bio = null where id = p_user;
    insert into private.moderation_log (admin_id, student_id, action, old_value) values ((select auth.uid()), p_user, 'bio', v_profile.bio);
  else
    update public.profiles set avatar_path = null where id = p_user;
    insert into private.moderation_log (admin_id, student_id, action, old_value) values ((select auth.uid()), p_user, 'photo', v_profile.avatar_path);
  end if;

  return jsonb_build_object(
    'name', coalesce(v_name, v_profile.display_name),
    'oldPhoto', case when p_action = 'photo' then v_profile.avatar_path end
  );
end;
$$;
revoke all on function public.admin_moderate_profile(uuid, text) from public, anon;
grant execute on function public.admin_moderate_profile(uuid, text) to authenticated;

-- The admin may delete a removed photo's file (students can only delete their own).
do $storage$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute $p$drop policy if exists "Admins remove any photo" on storage.objects$p$;
    execute $p$create policy "Admins remove any photo" on storage.objects for delete to authenticated
      using (bucket_id = 'avatars' and (select private.is_admin()))$p$;
    execute $p$drop policy if exists "Admins see any photo file" on storage.objects$p$;
    execute $p$create policy "Admins see any photo file" on storage.objects for select to authenticated
      using (bucket_id = 'avatars' and (select private.is_admin()))$p$;
  end if;
end
$storage$;
