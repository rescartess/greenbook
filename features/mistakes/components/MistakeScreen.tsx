"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button, cn } from "@/core/design/ui";
import {
  ExamBottomBar,
  ExamProblem,
  ExamTitle,
  ExamTopBar,
  FullscreenTool,
  MapButton,
  QuestionMapGrid,
  QuestionMapPopover,
  QuestionView,
  RichText,
  TypedAnswer,
  useArrowKeys,
  useWindowScreen,
  VerdictTag,
  type MapItem,
} from "@/core/question";
import { retryMistake } from "../actions";
import { retryNote, type Mistake, type RetryFeedback } from "../schema";

type Props = {
  title: string;
  /** The practice's mistakes, in the order of the list. */
  items: Mistake[];
  startId: string;
  /** What was checked so far, shared with the list underneath. */
  results: Record<string, RetryFeedback>;
  /** A question was checked, or null to clear it for another try. */
  onResult: (id: string, feedback: RetryFeedback | null) => void;
  studentName: string;
  onClose: () => void;
};

/** Mistakes on the Bluebook screen, over the whole window (owner request 17 Dec 2026): try, check, read why, next. */
export function MistakeScreen({ title, items, startId, results, onResult, studentName, onClose }: Props) {
  const [index, setIndex] = useState(() => Math.max(0, items.findIndex((m) => m.id === startId)));
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [split, setSplit] = useState(50);
  const rootRef = useRef<HTMLDivElement>(null);
  useWindowScreen(onClose);

  const current = items[index];
  const feedback = results[current.id] ?? null;
  const pick = picks[current.id] ?? "";
  const last = index === items.length - 1;

  const go = (i: number) => {
    setIndex(i);
    setProblem(null);
    setMapOpen(false);
    rootRef.current?.scrollTo({ top: 0 });
  };
  useArrowKeys(!mapOpen && index > 0 ? () => go(index - 1) : null, !mapOpen && !last ? () => go(index + 1) : null);

  const choose = (answer: string) => setPicks((all) => ({ ...all, [current.id]: answer }));
  const check = async () => {
    setChecking(true);
    setProblem(null);
    try {
      onResult(current.id, await retryMistake(current.id, pick));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "That didn’t work. Try again.");
    } finally {
      setChecking(false);
    }
  };
  const again = () => {
    choose("");
    onResult(current.id, null);
  };

  const mapItems: MapItem[] = items.map((m, i) => ({
    id: m.id,
    number: i + 1,
    state: results[m.id] ? (results[m.id].isCorrect ? "correct" : "wrong") : picks[m.id] ? "answered" : "unanswered",
    marked: false,
  }));

  // Drawn on the page itself: the list it opens from sits on a glass card, which would trap a fixed layer.
  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Mistakes: ${title}`}
      className="exam fixed inset-0 z-50 overflow-y-auto bg-paper font-sans"
    >
      <ExamTopBar
        left={<ExamTitle title={`Mistakes: ${title}`} />}
        right={
          <>
            <FullscreenTool />
            <Button size="sm" onClick={onClose}>
              Done
            </Button>
          </>
        }
      />
      <ExamProblem message={problem} />

      <main className="mx-auto max-w-[1600px] pb-28 min-[42rem]:pb-[79px]">
        <QuestionView
          key={current.id}
          number={index + 1}
          question={current}
          selectedId={feedback ? feedback.answer : pick || null}
          correctId={feedback?.correctAnswer ?? null}
          onChoose={feedback || checking ? undefined : choose}
          passageWidth={split}
          onResize={setSplit}
          fillHeight
          headerRight={feedback ? <VerdictTag correct={feedback.isCorrect} className="mr-1" /> : null}
          answerSlot={
            current.type === "spr" ? (
              <div className="flex flex-col gap-3">
                <TypedAnswer
                  key={feedback ? "checked" : "open"}
                  initial={feedback ? (feedback.answer ?? "") : pick}
                  disabled={Boolean(feedback) || checking}
                  onCommit={choose}
                />
                {feedback ? (
                  <p className="font-sans text-[15px]">
                    Correct answer: <strong>{feedback.correctAnswer}</strong>
                  </p>
                ) : null}
              </div>
            ) : undefined
          }
          footer={
            feedback ? (
              <section aria-live="polite" className="rounded-panel border border-hairline px-5 py-4 font-sans">
                <p className={cn("text-[15px] font-bold", feedback.isCorrect ? "text-correct" : "text-incorrect")}>
                  {feedback.isCorrect ? "Correct" : `Not quite. The answer is ${feedback.correctAnswer}.`}
                </p>
                {retryNote(feedback) ? <p className="mt-1 text-[15px]">{retryNote(feedback)}</p> : null}
                {feedback.explanation ? (
                  <RichText source={feedback.explanation} className="mt-2 text-[15px] leading-relaxed text-ink-soft" />
                ) : null}
              </section>
            ) : null
          }
        />
      </main>

      {mapOpen ? (
        <QuestionMapPopover title={title} onClose={() => setMapOpen(false)}>
          <QuestionMapGrid items={mapItems} currentId={current.id} onPick={(id) => go(items.findIndex((m) => m.id === id))} />
        </QuestionMapPopover>
      ) : null}

      <ExamBottomBar
        left={studentName}
        center={<MapButton label={`${index + 1} of ${items.length}`} open={mapOpen} onClick={() => setMapOpen((o) => !o)} />}
        right={
          <>
            {index > 0 ? (
              <Button variant="quiet" onClick={() => go(index - 1)}>
                Back
              </Button>
            ) : null}
            {!feedback ? (
              <Button onClick={() => void check()} disabled={!pick || checking}>
                {checking ? "Checking…" : "Check"}
              </Button>
            ) : feedback.mastered ? null : (
              <Button variant="quiet" onClick={again}>
                Try again
              </Button>
            )}
            <Button variant={feedback ? "primary" : "quiet"} onClick={last ? onClose : () => go(index + 1)}>
              {last ? "Done" : "Next"}
            </Button>
          </>
        }
      />
    </div>,
    document.body,
  );
}
