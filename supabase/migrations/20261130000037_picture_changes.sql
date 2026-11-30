-- 0037 Swapping a question's picture, with a record of what it was (owner approved 30 Nov 2026).
--
-- For the pictures plan: College Board's own drawings replace our PDF crops of the same SQB questions.
-- Nothing is lost: every swap is written down with the old picture's path, the old file stays in
-- storage, and admin_restore_picture puts the first picture back.

create table private.picture_changes (
  id bigint generated always as identity primary key,
  question_id uuid not null references public.questions (id) on delete cascade,
  old_path text,
  new_path text,
  changed_by uuid,
  changed_at timestamptz not null default now()
);
create index picture_changes_question on private.picture_changes (question_id, id);
alter table private.picture_changes enable row level security;
revoke all on private.picture_changes from public, anon, authenticated;

-- Admin: give a question another picture. Returns the path it had before.
create function public.admin_replace_picture(p_question_id uuid, p_new_path text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
begin
  if not private.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if p_new_path is null or p_new_path !~ '^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$' or p_new_path like '%..%' then
    raise exception 'That picture path isn’t allowed' using errcode = '22023';
  end if;
  select image_path into v_old from public.questions where id = p_question_id for update;
  if not found then
    raise exception 'No such question' using errcode = 'P0002';
  end if;
  if v_old is not distinct from p_new_path then
    return v_old;
  end if;
  insert into private.picture_changes (question_id, old_path, new_path, changed_by)
  values (p_question_id, v_old, p_new_path, (select auth.uid()));
  update public.questions set image_path = p_new_path where id = p_question_id;
  return v_old;
end;
$$;

-- Admin: put back the picture a question had before its first swap. Returns that path (null if it was never swapped).
create function public.admin_restore_picture(p_question_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_first private.picture_changes;
  v_now text;
begin
  if not private.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  select * into v_first from private.picture_changes where question_id = p_question_id order by id limit 1;
  if not found then
    return null;
  end if;
  select image_path into v_now from public.questions where id = p_question_id for update;
  if v_now is distinct from v_first.old_path then
    insert into private.picture_changes (question_id, old_path, new_path, changed_by)
    values (p_question_id, v_now, v_first.old_path, (select auth.uid()));
    update public.questions set image_path = v_first.old_path where id = p_question_id;
  end if;
  return v_first.old_path;
end;
$$;

revoke all on function public.admin_replace_picture(uuid, text) from public, anon;
revoke all on function public.admin_restore_picture(uuid) from public, anon;
grant execute on function public.admin_replace_picture(uuid, text) to authenticated;
grant execute on function public.admin_restore_picture(uuid) to authenticated;
