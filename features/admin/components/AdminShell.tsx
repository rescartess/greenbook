import Link from "next/link";
import type { ReactNode } from "react";
import { Logo, LogoMark } from "@/core/design/ui";
import { BtnLink, BerryStripe, Sticker, ThemeButton } from "@/core/shell";
import { Suspense } from "react";
import { flaggedLabel } from "../flag-format";
import { countFlags } from "../flags";
import { AdminNav, AdminNavLinks, HideOnFlags } from "./AdminNav";

/**
 * Frame for admin pages: a flat top bar and a wide content column.
 * `previewFlags` is only for the local preview with made-up data; the real number comes from the database.
 */
export function AdminShell({ children, previewFlags }: { children: ReactNode; previewFlags?: number }) {
  const badge = (
    <Suspense fallback={null}>
      <FlagBadge preview={previewFlags} />
    </Suspense>
  );
  return (
    <div className="gb-colors min-h-dvh bg-canvas">
      <BerryStripe />
      <header className="sticky top-0 z-20 border-b border-hairline bg-paper pt-1.5">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/admin" className="flex items-center gap-2.5 text-ink">
            <span className="inline-flex sm:hidden">
              <LogoMark size={34} />
            </span>
            <span className="hidden sm:inline-flex">
              <Logo size={28} />
            </span>
            <span className="inline-flex items-center gap-1.5 text-[15px] font-bold text-graphite">
              Admin <Sticker emoji="🛠️" size={16} tilt={0} />
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeButton />
            <BtnLink href="/english/dashboard" tone="quiet" className="h-9 px-3.5 text-[14px]">
              Student view
            </BtnLink>
          </div>
        </div>
        <div className="mx-auto max-w-[1280px] px-2.5 sm:px-4">
          <Suspense fallback={<AdminNavLinks />}>
            <AdminNav flagged={badge} />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto max-w-[1280px] px-4 pb-20 pt-8 sm:px-6">
        <Suspense fallback={null}>
          <HideOnFlags>
            <FlagNotice preview={previewFlags} />
          </HideOnFlags>
        </Suspense>
        {children}
      </main>
    </div>
  );
}

/** The red number next to "Flagged" in the menu: students with a flag nobody has checked yet. */
async function FlagBadge({ preview }: { preview?: number }) {
  const n = preview ?? (await countFlags());
  if (!n) return null;
  return (
    <span
      aria-label={`${flaggedLabel(n)}, not checked yet`}
      className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-flag px-1.5 text-[12px] font-bold leading-none text-paper tabular-nums"
    >
      {n}
    </span>
  );
}

/** The red line on top of the admin pages while a flag waits. */
async function FlagNotice({ preview }: { preview?: number }) {
  const n = preview ?? (await countFlags());
  if (!n) return null;
  return (
    <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[10px] border border-flag/40 bg-incorrect-tint px-4 py-3">
      <p className="flex items-center gap-2.5 text-[15px] font-semibold">
        <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-flag" />
        {flaggedLabel(n)}. {n === 1 ? "It opened" : "They opened"} far more questions than a student who is studying.
      </p>
      <Link href="/admin/flags" className="text-[15px] font-bold text-flag underline underline-offset-4">
        Check {n === 1 ? "it" : "them"}
      </Link>
    </div>
  );
}

export function AdminTitle({
  title,
  subtitle,
  back,
}: {
  title: string;
  subtitle?: string;
  back?: { href: string; label: string };
}) {
  return (
    <header className="mb-6">
      {back ? (
        <Link
          href={back.href}
          className="text-[14px] font-semibold text-graphite hover:text-ink"
        >
          {back.label}
        </Link>
      ) : null}
      <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-[-0.01em] sm:text-[32px]">
        {title}
      </h1>
      {subtitle ? (
        <p className="mt-1 text-[15px] text-graphite">{subtitle}</p>
      ) : null}
    </header>
  );
}

export function LoadingBlock({ height = 240 }: { height?: number }) {
  return (
    <div className="rounded-[var(--fp-r-card)] border border-hairline bg-paper" style={{ height }} />
  );
}
