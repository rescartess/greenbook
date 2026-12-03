"use client";

import { useState, useTransition } from "react";
import { Btn } from "@/core/shell";
import { checkFlags } from "../actions";

/** "Mark as checked": the student leaves the flagged list, and counting for them starts again from now. */
export function CheckFlagsButton({ studentId }: { studentId: string }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="flex flex-col items-start gap-1 sm:items-end">
      <Btn
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await checkFlags(studentId);
            setProblem(r.ok ? null : r.message);
          })
        }
      >
        {pending ? "Saving…" : "Mark as checked"}
      </Btn>
      {problem ? (
        <span role="alert" className="text-[13px] font-semibold text-flag">
          {problem}
        </span>
      ) : null}
    </span>
  );
}
