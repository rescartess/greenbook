/**
 * Supabase connection details. The URL and the publishable (anon) key are
 * public by design: security comes from the database's Row Level Security
 * rules, not from hiding these values.
 *
 * The defaults point at the live project (greenbook, Frankfurt). Environment
 * variables can override them, for example to use a test project. Setting
 * NEXT_PUBLIC_SUPABASE_URL to "off" switches login off and shows sample data.
 */
const LIVE_URL = "https://pgpotvnyomwrlmnhzcmy.supabase.co";
const LIVE_PUBLISHABLE_KEY = "sb_publishable_PnGwMmSZwM1AI-_GrUH1Gg_UDPdldiJ";

const urlSetting = process.env.NEXT_PUBLIC_SUPABASE_URL || LIVE_URL;
export const SUPABASE_URL = urlSetting === "off" ? "" : urlSetting;
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || LIVE_PUBLISHABLE_KEY;

export const AUTH_ENABLED = SUPABASE_URL !== "" && SUPABASE_PUBLISHABLE_KEY !== "";

/**
 * "Continue with Google" on the login page. Turn on only after Supabase Auth › Providers › Google
 * is enabled and saved with the client secret; otherwise the button opens an error page.
 */
export const GOOGLE_LOGIN = true;

/**
 * "Have a class code?" on the login page. Off since 28 Nov 2026 (owner request): everyone signs in
 * with Google; the code itself was switched off in the database too (Admin › Student login, empty).
 * To bring it back: set a code there and turn this on.
 */
export const CLASS_CODE_LOGIN = false;

/**
 * A banned account (migration 0046): the database refuses every request with this code,
 * and the student is sent to this page. The owner bans and unbans under Admin › Students.
 */
export const PAUSED_CODE = "P0040";
export const PAUSED_PATH = "/paused";

/** Where a signed-in student lands by default. */
export const HOME_AFTER_LOGIN = "/english/dashboard";

/**
 * Only allow redirects to our own pages (blocks "?next=https://evil.example").
 * Browsers read "\\" as "/" and drop tabs and line breaks inside an address, so "/\\evil.example" and
 * "/<tab>/evil.example" also mean another site (found 30 Nov 2026). Those characters are refused, and the
 * address must still point at this site once a browser has read it.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return HOME_AFTER_LOGIN;
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return HOME_AFTER_LOGIN;
  try {
    const base = "https://site.invalid";
    if (new URL(next, base).origin !== base) return HOME_AFTER_LOGIN;
  } catch {
    return HOME_AFTER_LOGIN;
  }
  return next;
}
