"use client";

import { unstable_isUnrecognizedActionError } from "next/navigation";

/**
 * When a new version of the site is published while a test is open, the open page still points at
 * the old version's server functions, and every save answers "not found" (found 30 Nov 2026: answers
 * picked after a publish were lost and Next stopped working until the student reloaded by hand).
 * The cure is to load the new version; the test itself lives on the server, so nothing else is lost.
 */

/** What these helpers need from the browser. Tests pass their own. */
export type StaleBuildEnv = {
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  reload: () => void;
  now: () => number;
};

const RELOADED_AT = "qt:stale-reload";
const PENDING = "qt:pending:";
/** Never reload twice in a row: if the first reload didn't help, the trouble is something else. */
const RELOAD_GAP_MS = 30_000;

function browserEnv(): StaleBuildEnv | null {
  if (typeof window === "undefined") return null;
  try {
    return { storage: window.sessionStorage, reload: () => window.location.reload(), now: () => Date.now() };
  } catch {
    return null; // storage switched off in this browser
  }
}

/** True when the server no longer knows this page's version (the site was updated while it was open). */
export function isStaleBuild(error: unknown): boolean {
  return unstable_isUnrecognizedActionError(error);
}

/**
 * If the error means "the site was updated", keeps the answer that couldn't be saved (`pending`) and
 * loads the new version. Returns true when the page is reloading; false when the error is something
 * else or a reload was just tried, so the caller shows its usual message.
 */
export function recoverFromStaleBuild(
  error: unknown,
  pending?: { key: string; value: unknown },
  env: StaleBuildEnv | null = browserEnv(),
): boolean {
  if (!env || !isStaleBuild(error)) return false;
  try {
    const last = Number(env.storage.getItem(RELOADED_AT) ?? 0);
    if (env.now() - last < RELOAD_GAP_MS) return false;
    if (pending) env.storage.setItem(PENDING + pending.key, JSON.stringify(pending.value));
    env.storage.setItem(RELOADED_AT, String(env.now()));
  } catch {
    return false;
  }
  env.reload();
  return true;
}

/** The answer kept by `recoverFromStaleBuild` for this key, if any. Reading it removes it. */
export function takePending<T>(key: string, env: StaleBuildEnv | null = browserEnv()): T | null {
  if (!env) return null;
  try {
    const raw = env.storage.getItem(PENDING + key);
    if (raw === null) return null;
    env.storage.removeItem(PENDING + key);
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
