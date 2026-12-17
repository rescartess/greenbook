"use client";

import { AnswerCheck } from "@/core/question";
import { retryMistake } from "../actions";
import { retryNote, type Mistake, type RetryFeedback } from "../schema";

type Props = {
  mistake: Mistake;
  number: number;
  /** What was checked on this visit, here or in full screen. */
  feedback: RetryFeedback | null;
  onResult: (feedback: RetryFeedback | null) => void;
};

/** Try one mistake again. Two right in a row and it leaves the list (on the next visit). */
export function MistakeRetry({ mistake, number, feedback, onResult }: Props) {
  const note = feedback ? retryNote(feedback) : null;
  return (
    <AnswerCheck
      key={feedback ? "checked" : "open"}
      number={number}
      question={mistake}
      initialFeedback={feedback}
      onCheck={async (answer) => {
        const f = await retryMistake(mistake.id, answer);
        onResult(f);
        return f;
      }}
      after={() =>
        feedback?.mastered ? (
          <p className="text-[15px] font-bold text-pine">{note}</p>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {note ? <p className="text-[15px] text-ink-soft">{note}</p> : null}
            <button type="button" onClick={() => onResult(null)} className="inline-flex h-9 items-center rounded-[10px] border border-hairline bg-paper px-4 text-[14px] font-bold hover:bg-mist">
              Try again
            </button>
          </div>
        )
      }
    />
  );
}
