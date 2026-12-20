import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { AUTH_ENABLED, HOME_AFTER_LOGIN, PAUSED_CODE, PAUSED_PATH } from "@/core/config/supabase";
import { createDbClient } from "@/core/db/server";

export type CurrentUser = { id: string; name: string; initials: string; role: "student" | "admin" };

const SAMPLE_USER: CurrentUser = { id: "sample", name: "Aziza Karimova", initials: "AK", role: "student" };

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : name.slice(0, 2);
  return letters.toUpperCase();
}

/**
 * The signed-in student, checked against Supabase on the server.
 * Sends signed-out visitors to /login. Must be called inside a <Suspense> boundary.
 * Until Supabase is connected it returns a sample student.
 * Asked once per page: the side menu and the page share the answer (React cache, one request only).
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  if (!AUTH_ENABLED) return SAMPLE_USER;

  const supabase = await createDbClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("display_name, role")
    .eq("id", userId)
    .single();
  // A banned account: the database refuses everything, so every student page ends up here.
  if (error?.code === PAUSED_CODE) redirect(PAUSED_PATH);

  const email = typeof data?.claims?.email === "string" ? data.claims.email : "";
  const name = profile?.display_name || email.split("@")[0] || "Student";
  return { id: userId, name, initials: initialsOf(name), role: profile?.role === "admin" ? "admin" : "student" };
});

/**
 * For admin pages: the signed-in admin, or a plain "not found" page for everyone else,
 * so students can't even tell the admin area exists. The database rules check again.
 */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (user.role !== "admin") notFound();
  return user;
}

/**
 * For the /paused page: is this visitor really a banned account?
 * Signed-out visitors go to /login and everyone who isn't banned goes back to the site.
 */
export async function requirePaused(): Promise<void> {
  if (!AUTH_ENABLED) return;
  const supabase = await createDbClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");
  const { error } = await supabase.from("profiles").select("id").eq("id", userId).single();
  if (error?.code !== PAUSED_CODE) redirect(HOME_AFTER_LOGIN);
}
