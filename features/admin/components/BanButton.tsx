"use client";

import { useState, useTransition } from "react";
import { Btn } from "@/core/shell";
import { setBan } from "../actions";

/**
 * Ban or unban one student. Ban asks once more; unban is one tap.
 * A banned student sees "Account paused" on every page until they are unbanned. Nothing of theirs is deleted.
 */
export function BanButton({ studentId, banned }: { studentId: string; banned: boolean }) {
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (next: boolean) =>
    start(async () => {
      const r = await setBan(studentId, next);
      setProblem(r.ok ? null : r.message);
      setAsking(false);
    });

  return (
    <span className="flex flex-col items-start gap-1 sm:items-end">
      {banned ? (
        <Btn tone="quiet" disabled={pending} onClick={() => run(false)}>
          {pending ? "Saving…" : "Unban"}
        </Btn>
      ) : asking ? (
        <span className="flex flex-wrap items-center gap-2">
          <Btn tone="quiet" disabled={pending} className="border-flag! bg-flag! text-paper!" onClick={() => run(true)}>
            {pending ? "Saving…" : "Yes, ban"}
          </Btn>
          <Btn tone="quiet" disabled={pending} onClick={() => setAsking(false)}>
            Cancel
          </Btn>
        </span>
      ) : (
        <Btn tone="quiet" className="text-flag!" onClick={() => (setProblem(null), setAsking(true))}>
          Ban
        </Btn>
      )}
      {problem ? (
        <span role="alert" className="text-[13px] font-semibold text-flag">
          {problem}
        </span>
      ) : null}
    </span>
  );
}
