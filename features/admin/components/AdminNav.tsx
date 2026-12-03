"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/core/design/ui";

const FLAGS_HREF = "/admin/flags";

const LINKS = [
  { href: "/admin/students", label: "Students", match: (p: string) => p.startsWith("/admin/students") },
  { href: FLAGS_HREF, label: "Flagged", match: (p: string) => p.startsWith(FLAGS_HREF) },
  {
    href: "/admin",
    label: "Tests",
    match: (p: string) => p === "/admin" || ["/admin/tests", "/admin/modules", "/admin/questions"].some((s) => p.startsWith(s)),
  },
  { href: "/admin/import", label: "Import", match: (p: string) => p.startsWith("/admin/import") },
  { href: "/admin/backup", label: "Backup", match: (p: string) => p.startsWith("/admin/backup") },
  { href: "/admin/pictures", label: "Pictures", match: (p: string) => p.startsWith("/admin/pictures") },
];

/**
 * The admin's main menu: Students, Flagged, Tests, Import, Backup, Pictures.
 * `flagged` is the red number next to Flagged (made on the server, see `FlagBadge`).
 */
export function AdminNav({ flagged }: { flagged?: ReactNode }) {
  return <AdminNavLinks path={usePathname()} flagged={flagged} />;
}

/** The links themselves; with no path (while the page loads) nothing is marked. */
export function AdminNavLinks({ path = "", flagged }: { path?: string; flagged?: ReactNode }) {
  return (
    <nav aria-label="Admin" className="flex gap-1 overflow-x-auto">
      {LINKS.map((l) => {
        const on = l.match(path);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "relative flex h-11 shrink-0 items-center px-3.5 text-[15px] font-semibold transition-colors",
              on ? "text-ink after:absolute after:inset-x-3 after:bottom-0 after:h-[2.5px] after:rounded-full after:bg-pine" : "text-graphite hover:text-ink",
            )}
          >
            {l.label}
            {l.href === FLAGS_HREF ? flagged : null}
          </Link>
        );
      })}
    </nav>
  );
}

/** The red notice on top of every admin page except Flagged itself (`children` is made on the server). */
export function HideOnFlags({ children }: { children: ReactNode }) {
  return usePathname().startsWith(FLAGS_HREF) ? null : children;
}
