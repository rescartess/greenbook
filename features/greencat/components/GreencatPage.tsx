import { notFound } from "next/navigation";
import { GREENCAT_URL } from "@/core/config/greencat";
import { DevShell, PageTitle } from "@/core/shell";

/**
 * /[subject]/greencat (owner request 5 Dec 2026): Greencat, the owner's live quiz-game site, inside
 * QuantumTest. Greencat runs on its own server; this page only frames it, so classes can host,
 * join with a code or QR, and play solo without leaving QuantumTest.
 */
export function GreencatPage() {
  return (
    <>
      <PageTitle
        title="Greencat"
        emoji="🐱"
        subtitle="Play it live."
        aside={
          <a
            href={GREENCAT_URL}
            target="_blank"
            rel="noopener"
            className="inline-flex h-10 items-center rounded-[min(var(--fp-r-btn),12px)] border border-hairline bg-paper px-4 text-[14px] font-semibold text-ink hover:border-pine"
          >
            Open in a new tab
          </a>
        }
      />
      <div className="overflow-hidden rounded-[var(--fp-r-card)] border border-hairline bg-paper">
        <iframe
          src={GREENCAT_URL}
          title="Greencat"
          allow="clipboard-write"
          className="block h-[calc(100dvh-220px)] min-h-[560px] w-full border-0"
        />
      </div>
    </>
  );
}

/** /dev/pages/greencat: the page inside the app frame, for local checks. Hidden in production. */
export function GreencatPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <DevShell>
      <GreencatPage />
    </DevShell>
  );
}
