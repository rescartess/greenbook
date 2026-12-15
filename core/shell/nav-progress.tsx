"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * A thin bar in the design's main color across the top of the student pages (owner request 15 Dec 2026:
 * "there is a slight delay when opening tabs ... make it animated so the delay looks intentional"). A click
 * on a link to another page starts it, but only if the page hasn't changed within 120 ms, so fast pages show
 * nothing; it grows towards 90% while the page loads and fills up and fades when the new page is there.
 */
export function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const timer = useRef(0);
  const safety = useRef(0);
  const where = useRef("");

  // A click on a link to another page of this site.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname + url.search === location.pathname + location.search) return;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setState("loading"), 120);
      window.clearTimeout(safety.current);
      safety.current = window.setTimeout(() => setState("idle"), 10000); // a page that never came
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // The new page is here: finish.
  useEffect(() => {
    const now = pathname + "?" + search.toString();
    if (where.current && where.current !== now) {
      window.clearTimeout(timer.current);
      window.clearTimeout(safety.current);
      setState((s) => (s === "loading" ? "done" : "idle"));
    }
    where.current = now;
  }, [pathname, search]);

  useEffect(() => {
    if (state !== "done") return;
    const t = window.setTimeout(() => setState("idle"), 420);
    return () => window.clearTimeout(t);
  }, [state]);

  if (state === "idle") return null;
  return <div aria-hidden="true" className={state === "done" ? "qt-nav-progress qt-nav-progress-done" : "qt-nav-progress"} />;
}
