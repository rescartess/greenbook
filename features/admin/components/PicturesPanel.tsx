"use client";

import { useState } from "react";
import { createBrowserDbClient } from "@/core/db/browser";
import { Panel } from "@/core/design/ui";
import { Btn } from "@/core/shell";
import { QUESTION_IMAGE_BUCKET, questionImageUrl } from "@/core/question";
import { cbDrawingPath, cbStem, findCbEntry, singleDrawing, type CbListEntry, type CbQuestion } from "../cb-pictures";
import { drawingFile, loadsAsPicture } from "../svg-dom";

/** College Board's public question bank (the same service their Educator Question Bank page uses). */
const CB = "https://qbank-api.collegeboard.org/msreportingquestionbank-prod/questionbank/digital";
const CB_LISTS = [
  { asmtEventId: 99, test: 2, domain: "H,P,Q,S" },
  { asmtEventId: 99, test: 1, domain: "INI,CAS,EOI,SEC" },
];

type Ready = { stem: string; questionIds: string[]; oldPath: string; svg: string; preview: string };
type Plan = { ready: Ready[]; done: number; left: Record<string, number> };

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${CB}/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`College Board answered ${res.status}. Try again in a minute.`);
  return (await res.json()) as T;
}

/** Runs `work` over `items`, a few at a time. */
async function inBatches<T>(items: T[], size: number, work: (item: T) => Promise<void>, tick: (done: number) => void) {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(work));
    tick(Math.min(items.length, i + size));
  }
}

const svgBlob = (svg: string) => new Blob([svg], { type: "image/svg+xml" });

export function PicturesPanel() {
  const [busy, setBusy] = useState<string | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [result, setResult] = useState<string[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const guarded = async (work: () => Promise<void>) => {
    setProblem(null);
    setResult(null);
    try {
      await work();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const check = () =>
    guarded(async () => {
      setBusy("Reading our pictures…");
      setPlan(null);
      const db = createBrowserDbClient();
      const { data, error } = await db
        .from("questions")
        .select("id, image_path")
        .or("image_path.like.sqb-math/%,image_path.like.sqb-2026-11/%,image_path.like.cb/%")
        .range(0, 1999);
      if (error) throw new Error(`Couldn’t read the questions: ${error.message}`);
      const byStem = new Map<string, { ids: string[]; path: string }>();
      let done = 0;
      for (const q of data) {
        if (!q.image_path) continue;
        if (q.image_path.startsWith("cb/")) done += 1;
        const stem = cbStem(q.image_path);
        if (stem) byStem.set(stem, { ids: [...(byStem.get(stem)?.ids ?? []), q.id], path: q.image_path });
      }

      setBusy("Reading College Board’s list…");
      const list = (await Promise.all(CB_LISTS.map((body) => post<CbListEntry[]>("get-questions", body)))).flat();

      const ready: Ready[] = [];
      const left: Record<string, number> = {};
      const leave = (reason: string) => void (left[reason] = (left[reason] ?? 0) + 1);
      const stems = [...byStem.keys()].sort();
      await inBatches(
        stems,
        6,
        async (stem) => {
          const ours = byStem.get(stem);
          const entry = findCbEntry(list, stem);
          if (!ours || !entry) return leave("not in College Board’s list");
          if (!entry.external_id) return leave("an older question (College Board has a picture, not a drawing)");
          const found = singleDrawing(await post<CbQuestion>("get-question", { external_id: entry.external_id }));
          if (found.kind === "skip") return leave(found.reason);
          const svg = drawingFile(found.svg);
          if (!svg || !(await loadsAsPicture(svgBlob(svg)))) return leave("the drawing could not be made into a picture file");
          ready.push({ stem, questionIds: ours.ids, oldPath: ours.path, svg, preview: URL.createObjectURL(svgBlob(svg)) });
        },
        (n) => setBusy(`Looking at College Board’s questions… ${n} of ${stems.length}`),
      );
      ready.sort((a, b) => a.stem.localeCompare(b.stem));
      setPlan({ ready, done, left });
    });

  const replace = () =>
    guarded(async () => {
      if (!plan) return;
      const db = createBrowserDbClient();
      const failed: string[] = [];
      let swapped = 0;
      await inBatches(
        plan.ready,
        4,
        async ({ stem, questionIds, svg }) => {
          const path = cbDrawingPath(stem);
          const up = await db.storage.from(QUESTION_IMAGE_BUCKET).upload(path, svgBlob(svg), { contentType: "image/svg+xml", upsert: true });
          if (up.error) return void failed.push(`${stem}: ${up.error.message}`);
          // Only point the question at the new file once it really shows as a picture from storage.
          if (!(await loadsAsPicture(questionImageUrl(path)))) return void failed.push(`${stem}: the stored file doesn’t show as a picture`);
          for (const id of questionIds) {
            const { error } = await db.rpc("admin_replace_picture", { p_question_id: id, p_new_path: path });
            if (error) failed.push(`${stem}: ${error.message}`);
            else swapped += 1;
          }
        },
        (n) => setBusy(`Swapping pictures… ${n} of ${plan.ready.length}`),
      );
      setPlan(null);
      setResult([
        `${swapped} questions now show College Board’s drawing.`,
        ...(failed.length ? [`${failed.length} could not be swapped: ${failed.slice(0, 5).join("; ")}`] : []),
        "The old pictures are still stored and every swap is written down, so they can be put back.",
      ]);
    });

  const putBack = () =>
    guarded(async () => {
      setBusy("Putting the old pictures back…");
      setPlan(null);
      const db = createBrowserDbClient();
      const { data, error } = await db.from("questions").select("id").like("image_path", "cb/%").range(0, 1999);
      if (error) throw new Error(`Couldn’t read the questions: ${error.message}`);
      let back = 0;
      await inBatches(
        data,
        6,
        async ({ id }) => {
          const { error: failed } = await db.rpc("admin_restore_picture", { p_question_id: id });
          if (!failed) back += 1;
        },
        (n) => setBusy(`Putting the old pictures back… ${n} of ${data.length}`),
      );
      setResult([`${back} of ${data.length} questions show their old picture again.`]);
    });

  return (
    <Panel className="flex flex-col gap-4 p-6">
      <div>
        <h2 className="text-lg font-bold">SQB questions</h2>
        <p className="mt-1 text-[15px] text-graphite">
          Checks each SQB picture against College Board’s question bank. Where College Board has one drawing for the question, it replaces our crop. Wording
          and answers are not touched.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Btn onClick={check} disabled={busy !== null} className="h-11 px-5 text-[16px]">
          Check pictures
        </Btn>
        {plan && plan.ready.length > 0 ? (
          <Btn onClick={replace} disabled={busy !== null} className="h-11 px-5 text-[16px]">
            Swap {plan.ready.length} pictures
          </Btn>
        ) : null}
        {plan && plan.done > 0 ? (
          <Btn tone="quiet" onClick={putBack} disabled={busy !== null} className="h-11 px-5 text-[16px]">
            Put the old pictures back
          </Btn>
        ) : null}
        {busy ? (
          <span className="text-[15px] text-graphite" aria-live="polite">
            {busy}
          </span>
        ) : null}
      </div>
      {plan ? (
        <ul className="list-disc pl-5 text-[15px] leading-relaxed">
          <li>{plan.ready.length} pictures can be swapped for a drawing now</li>
          <li>{plan.done} questions already show a College Board drawing</li>
          {Object.entries(plan.left).map(([reason, n]) => (
            <li key={reason}>
              {n} left as they are: {reason}
            </li>
          ))}
        </ul>
      ) : null}
      {plan && plan.ready.length > 0 ? (
        <div>
          <h3 className="text-[15px] font-bold">Ours now, then College Board’s</h3>
          <ul className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {plan.ready.map((r) => (
              <li key={r.stem} className="rounded-[10px] border border-hairline bg-white p-2">
                <p className="text-[12px] text-black/60">{r.stem}</p>
                <div className="mt-1 grid grid-cols-2 items-start gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={questionImageUrl(r.oldPath)} alt="Our picture now" loading="lazy" className="max-h-56 max-w-full justify-self-center object-contain" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.preview} alt="College Board’s drawing" loading="lazy" className="max-h-56 max-w-full justify-self-center object-contain" />
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {result ? (
        <ul className="list-disc pl-5 text-[15px] leading-relaxed">
          {result.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}
      {problem ? (
        <p role="alert" className="text-[15px] font-semibold text-incorrect">
          {problem}
        </p>
      ) : null}
    </Panel>
  );
}
