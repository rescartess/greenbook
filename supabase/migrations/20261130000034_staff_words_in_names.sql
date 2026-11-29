-- 0034 Names that look like staff, second pass (found in the audit of 30 Nov 2026).
--
-- 0031 refused a name only when the WHOLE name (letters only) was a staff word, so "QuantumTest Admin",
-- "Admin Team", "admin_2" and "QuantumTestOfficial" were all allowed and could pose as staff on the
-- leaderboard and on profiles. Now a name is refused when
--   * the whole name, letters only, is a staff word (as before), or
--   * any one of its words is a staff word ("The Moderator", "admin_2"), or
--   * the site's name appears anywhere in it ("QuantumTestOfficial", "Support Quantum-Test").
-- Ordinary names that merely contain those letters (Admina, Badminton, Modesto, Mustaffa) stay fine.
-- No existing name breaks the new rule (checked on the live database before applying: 0 of 139).
-- The same function guards new sign-ups (private.handle_new_user falls back to "Student").

create or replace function private.reserved_name(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select
    lower(regexp_replace(coalesce(p_name, ''), '[^a-zA-Z]', '', 'g'))
      in ('admin', 'administrator', 'moderator', 'mod', 'support', 'staff', 'owner', 'system', 'root', 'quantumtest')
    or lower(regexp_replace(coalesce(p_name, ''), '[^a-zA-Z]', '', 'g')) like '%quantumtest%'
    or exists (
      select 1
      from regexp_split_to_table(lower(coalesce(p_name, '')), '[^a-z]+') as w
      where w in ('admin', 'administrator', 'moderator', 'mod', 'support', 'staff', 'owner', 'system', 'root', 'quantumtest')
    );
$$;
