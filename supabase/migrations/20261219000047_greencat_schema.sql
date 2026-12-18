-- 0047 Greencat's data lives here (owner, 19 Dec 2026: "alright u can move it to supabase").
--
-- Greencat (the owner's quiz-game site, repo rescartess/sprig, web server on Render) used Render's
-- free Postgres, which expires on 4 Jan 2027. Its rows now live in this database, in a schema of
-- their own: "greencat". Greencat's server signs in as greencat_app, which may create and use
-- tables in that schema and nothing else. Its default search_path is greencat, so the server's unqualified tables (gc_users,
-- gc_sets, ...) are created and read there. QuantumTest's tables are untouched.
--
-- Nobody else can reach the schema: the Data API roles (anon, authenticated) get no rights on it,
-- and it is not in the API's exposed schemas, so students can never read Greencat's answers or logins.
--
-- The role has no password here (this repo is public). The owner sets one by running
--   select private.greencat_connection_url();
-- in Supabase's SQL editor: it gives the role a new random password and returns the full address
-- for Render's GREENCAT_DB_URL setting (session pooler, IPv4). Running it again replaces the
-- password, so the new address must then be pasted into Render.

create role greencat_app login noinherit connection limit 10;
create schema greencat;
revoke all on schema greencat from public;
grant usage, create on schema greencat to greencat_app;
alter role greencat_app set search_path = greencat;

create function private.greencat_connection_url()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  pw text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  execute format('alter role greencat_app password %L', pw);
  return 'postgresql://greencat_app.pgpotvnyomwrlmnhzcmy:' || pw
    || '@aws-0-eu-central-1.pooler.supabase.com:5432/postgres';
end;
$$;
revoke all on function private.greencat_connection_url() from public, anon, authenticated;
