"use client";

import { useState, useTransition } from "react";
import { Btn } from "@/core/shell";
import { moderateProfile, type ModerateAction } from "../actions";

const LABEL: Record<ModerateAction, { button: string; ask: string }> = {
  name: { button: "Reset name", ask: "Give this student a plain name like “Student 3f9a2c”? They can pick a new one." },
  bio: { button: "Remove bio", ask: "Remove this student’s bio? They can write a new one." },
  photo: { button: "Remove photo", ask: "Remove this student’s photo? The file is deleted too." },
};

/** Admin tools for a profile that breaks the rules: reset the name, remove the bio or photo. Each asks once more. */
export function ModerateProfile({ studentId, hasBio, hasPhoto }: { studentId: string; hasBio: boolean; hasPhoto: boolean }) {
  const [asking, setAsking] = useState<ModerateAction | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const actions: ModerateAction[] = ["name", ...(hasBio ? (["bio"] as const) : []), ...(hasPhoto ? (["photo"] as const) : [])];

  return (
    <div className="mt-5 border-t border-hairline pt-4">
      <p className="text-[13px] font-semibold text-graphite">Moderation</p>
      {asking ? (
        <div className="mt-2 rounded-[10px] border border-incorrect/40 bg-incorrect-tint p-3">
          <p className="text-[14px]">{LABEL[asking].ask}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn
              disabled={pending}
              className="bg-incorrect text-paper hover:bg-incorrect"
              onClick={() =>
                start(async () => {
                  const r = await moderateProfile(studentId, asking);
                  setMessage(r.message);
                  setAsking(null);
                })
              }
            >
              {pending ? "Working…" : LABEL[asking].button}
            </Btn>
            <Btn tone="quiet" disabled={pending} onClick={() => setAsking(null)}>
              Cancel
            </Btn>
          </div>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          {actions.map((a) => (
            <Btn key={a} tone="quiet" onClick={() => (setMessage(null), setAsking(a))}>
              {LABEL[a].button}
            </Btn>
          ))}
        </div>
      )}
      {message && (
        <p role="status" className="mt-2 text-[14px] font-semibold">
          {message}
        </p>
      )}
    </div>
  );
}
