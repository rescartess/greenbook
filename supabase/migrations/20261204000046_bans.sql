-- 0046 The owner can ban and unban any student (owner request 4 Dec 2026:
-- "add me manual ban/unban button ... i should be able to ban/unban any student as well").
--
-- A ban is a row in private.bans. While it is there, the Data API refuses every request the
-- student makes: public.check_request() runs before each request (PostgREST's "pre-request"
-- hook, switched on at the end of this file) and stops a banned account with P0040. So a banned
-- student gets no questions, no answers, no profile, nothing, whichever page or function they
-- try, including ones written later. Unban deletes the row and everything works again; nothing
-- the student did is removed.
--
-- The hook only covers the Data API (not sign-in, not file storage). That is enough here: all
-- questions, answers and student activity go through the Data API.
--
-- Admins can't be banned, and the hook never stops an admin.

create table private.bans (
  user_id uuid primary key references auth.users (id) on delete cascade,
  banned_at timestamptz not null default now(),
  banned_by uuid
);
-- No rules on purpose: only the functions below read or write it.
alter table private.bans enable row level security;

-- Runs before every Data API request. One primary-key lookup.
-- It also leaves a mark for this request ("app.ban_check"), so admin_list_bans() can tell the
-- admin whether the hook is really switched on.
create function public.check_request()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform set_config('app.ban_check', 'on', true);
  if exists (select 1 from private.bans b where b.user_id = (select auth.uid()))
     and not coalesce((select private.is_admin()), false) then
    raise exception 'This account is paused.' using errcode = 'P0040';
  end if;
end;
$$;

-- Ban (true) or unban (false) a student. Returns whether the student is banned afterwards.
create function public.admin_set_ban(p_user uuid, p_banned boolean)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_changed integer;
begin
  if not private.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if p_banned is null then
    raise exception 'Ban or unban?' using errcode = '22023';
  end if;
  select role into v_role from public.profiles where id = p_user;
  if not found then
    raise exception 'No such student' using errcode = 'P0002';
  end if;
  if v_role = 'admin' then
    raise exception 'Admins can’t be banned' using errcode = '42501';
  end if;

  if p_banned then
    insert into private.bans (user_id, banned_by) values (p_user, (select auth.uid())) on conflict (user_id) do nothing;
  else
    delete from private.bans where user_id = p_user;
  end if;
  get diagnostics v_changed = row_count;
  if v_changed > 0 then
    insert into private.moderation_log (admin_id, student_id, action)
    values ((select auth.uid()), p_user, case when p_banned then 'ban' else 'unban' end);
  end if;
  return p_banned;
end;
$$;

-- Who is banned, and whether bans are being enforced for this request.
create function public.admin_list_bans()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'active', coalesce(current_setting('app.ban_check', true), '') = 'on',
    'banned', coalesce((
      select jsonb_agg(jsonb_build_object('userId', b.user_id, 'at', b.banned_at) order by b.banned_at desc)
      from private.bans b
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.check_request() from public;
grant execute on function public.check_request() to anon, authenticated;
revoke all on function public.admin_set_ban(uuid, boolean) from public, anon;
revoke all on function public.admin_list_bans() from public, anon;
grant execute on function public.admin_set_ban(uuid, boolean) to authenticated;
grant execute on function public.admin_list_bans() to authenticated;

-- Switch the hook on. Supabase's Data API signs in as "authenticator" and reads this setting;
-- the test database has no such role, so there the function is called directly.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.check_request() to service_role;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticator') then
    alter role authenticator set pgrst.db_pre_request = 'public.check_request';
  end if;
end;
$$;
notify pgrst, 'reload config';

-- To switch the hook off in an emergency (bans then stop working, nothing else changes):
--   alter role authenticator reset pgrst.db_pre_request;  notify pgrst, 'reload config';
