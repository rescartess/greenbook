"use client";

import { useState } from "react";
import { enterFullscreen, toPlainText } from "@/core/question";
import { Btn, Card } from "@/core/shell";
import { groupMistakes, type Mistake, type RetryFeedback } from "../schema";
import { MistakeRetry } from "./MistakeRetry";
import { MistakeScreen } from "./MistakeScreen";

/** The questions, grouped by area and question type. Open one to try it again, here or in full screen. */
export function MistakeQuestions({ list, title, studentName }: { list: Mistake[]; title: string; studentName: string }) {
  const [results, setResults] = useState<Record<string, RetryFeedback>>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const groups = groupMistakes(list);
  const ordered = groups.flatMap((g) => g.topics.flatMap((t) => t.items));
  const numberOf = new Map(ordered.map((m, i) => [m.id, i + 1]));

  const setResult = (id: string, feedback: RetryFeedback | null) =>
    setResults(({ [id]: _old, ...rest }) => (feedback ? { ...rest, [id]: feedback } : rest));
  const openFull = (id: string) => {
    enterFullscreen(); // straight from the click, or the browser refuses
    setOpenId(id);
  };

  return (
    <div className="flex flex-col gap-6">
      <Btn className="self-start" onClick={() => openFull(ordered[0].id)}>
        Review in full screen
      </Btn>
      {groups.map((group) => (
        <section key={group.area}>
          <h2 className="mb-3 text-[17px] font-bold">{group.area}</h2>
          <Card flush className="overflow-hidden">
            {group.topics.map((topic) => (
              <div key={topic.topic} className="border-b border-hairline last:border-b-0">
                <h3 className="px-5 pb-2 pt-4 text-[14px] font-semibold text-graphite sm:px-6">{topic.topic}</h3>
                <ul className="divide-y divide-hairline">
                  {topic.items.map((m) => (
                    <li key={m.id}>
                      <details className="group">
                        <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-3.5 hover:bg-mist sm:px-6 [&::-webkit-details-marker]:hidden">
                          <span className="w-7 shrink-0 text-[14px] font-semibold tabular-nums text-graphite">
                            {numberOf.get(m.id)}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[15px]">{toPlainText(m.passage || m.prompt)}</span>
                          <span className="shrink-0 text-[13px] text-graphite tabular-nums">
                            Missed {m.timesWrong === 1 ? "once" : `${m.timesWrong} times`}
                          </span>
                        </summary>
                        <div className="border-t border-hairline bg-mist px-3 pb-5 pt-3 sm:px-5">
                          <div className="mb-3 flex justify-end">
                            <button type="button" onClick={() => openFull(m.id)} className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-hairline bg-paper px-4 text-[14px] font-bold hover:bg-mist">
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
                              </svg>
                              Full screen
                            </button>
                          </div>
                          <MistakeRetry
                            mistake={m}
                            number={numberOf.get(m.id) ?? 1}
                            feedback={results[m.id] ?? null}
                            onResult={(f) => setResult(m.id, f)}
                          />
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </Card>
        </section>
      ))}
      {openId ? (
        <MistakeScreen
          title={title}
          items={ordered}
          startId={openId}
          results={results}
          onResult={setResult}
          studentName={studentName}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </div>
  );
}
