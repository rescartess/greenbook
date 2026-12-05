import { notFound } from "next/navigation";
import { DevShell, PageTitle } from "@/core/shell";
import { GreencatFrame } from "./GreencatFrame";

/**
 * /[subject]/greencat (owner request 5 Dec 2026): Greencat, the owner's live quiz-game site, inside
 * QuantumTest. Greencat runs on its own server; this page only frames it. Students are signed in
 * to Greencat as themselves, as students (`GreencatFrame`); teachers use Greencat's own site.
 */
export function GreencatPage() {
  return (
    <>
      <PageTitle
        title="Greencat"
        emoji="🐱"
        subtitle="Play it live."
      />
      <div className="overflow-hidden rounded-[var(--fp-r-card)] border border-hairline bg-paper">
        <GreencatFrame />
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
