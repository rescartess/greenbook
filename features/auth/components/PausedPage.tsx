import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/core/design/ui";
import { Btn } from "@/core/shell";
import { signOut } from "../actions";
import { requirePaused } from "../queries";

/** /paused: what a banned student sees instead of the site (migration 0046). Nothing of theirs is deleted. */
export function PausedPage() {
  return (
    <main className="gb-colors relative flex min-h-dvh flex-col bg-canvas">
      <header className="relative border-b border-hairline bg-paper">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center px-5 pt-1.5 sm:px-8">
          <Link href="/" className="text-ink">
            <Logo size={30} />
          </Link>
        </div>
      </header>
      <div className="relative flex flex-1 items-start justify-center px-5 py-12 sm:items-center sm:py-16">
        <section className="rp-card w-full max-w-[400px] rounded-[var(--fp-r-card)] border border-hairline bg-paper px-6 py-9 sm:px-8">
          <h1 className="text-[32px] leading-tight tracking-[-0.03em]">Account paused.</h1>
          <p className="mt-1.5 text-[15px] text-graphite">This account can’t be used right now. Nothing was deleted.</p>
          <Suspense fallback={<div className="mt-7 h-10" />}>
            <LogOut />
          </Suspense>
        </section>
      </div>
    </main>
  );
}

async function LogOut() {
  await requirePaused();
  return (
    <form action={signOut} className="mt-7">
      <Btn type="submit" tone="quiet" className="w-full">
        Log out
      </Btn>
    </form>
  );
}
