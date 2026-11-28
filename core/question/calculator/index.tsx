"use client";

import { lazy, Suspense } from "react";

/**
 * QuantumTest's own calculators for the Math screens (owner request 29 Nov 2026), loaded only when a
 * student first opens the calculator. Used while there is no Desmos license (core/config/desmos.ts).
 */
const Graphing = lazy(() => import("./Graphing"));
const Scientific = lazy(() => import("./Scientific"));

export function OwnCalculator({ kind, visible }: { kind: "graphing" | "scientific"; visible: boolean }) {
  return (
    <div className={visible ? "absolute inset-0" : "invisible absolute inset-0"} aria-hidden={!visible}>
      <Suspense fallback={<p className="px-5 py-5 text-[15px] text-graphite">Loading the calculator…</p>}>
        {kind === "graphing" ? <Graphing visible={visible} /> : <Scientific visible={visible} />}
      </Suspense>
    </div>
  );
}
