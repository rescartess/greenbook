import { Suspense } from "react";
import { requireAdmin } from "@/features/auth";
import { AdminTitle, LoadingBlock } from "./AdminShell";
import { PicturesPanel } from "./PicturesPanel";

/** Admin: swap our SQB picture crops for College Board's own drawings (pictures plan, step 2; owner approved 30 Nov 2026). */
export function PicturesPage() {
  return (
    <>
      <AdminTitle title="Pictures" subtitle="College Board’s own drawings in place of our PDF crops." />
      <Suspense fallback={<LoadingBlock height={220} />}>
        <Guarded />
      </Suspense>
    </>
  );
}

async function Guarded() {
  await requireAdmin();
  return <PicturesPanel />;
}
