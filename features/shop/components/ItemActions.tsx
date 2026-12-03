"use client";

import { useState, useTransition } from "react";
import { Btn } from "@/core/shell";
import { buyItem, wearItem } from "../actions";
import { amountText, type ShopItem } from "../schema";

/**
 * The buttons under one shop item: Buy (asks once more, because the price is spent for good),
 * or Put on / Take off for something already bought. `short` is how much is still missing (0: enough).
 */
export function ItemActions({ item, short, preview = false }: { item: ShopItem; short: number; preview?: boolean }) {
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (work: () => Promise<{ ok: boolean; message: string | null }>) =>
    start(async () => {
      if (preview) return setAsking(false);
      const r = await work();
      setProblem(r.ok ? null : r.message);
      setAsking(false);
    });

  if (item.owned) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Btn tone={item.worn ? "quiet" : "primary"} disabled={pending} onClick={() => run(() => wearItem(item.id, !item.worn))}>
          {pending ? "Saving…" : item.worn ? "Take off" : "Put on"}
        </Btn>
        <span className="text-[14px] font-semibold text-graphite">{item.worn ? "On your profile now" : "Yours"}</span>
        {problem ? <Problem text={problem} /> : null}
      </div>
    );
  }

  if (short > 0) {
    return (
      <Btn tone="quiet" disabled className="w-full">
        {amountText(short, item.currency)} to go
      </Btn>
    );
  }

  if (asking) {
    return (
      <div>
        <p className="text-[14px] font-semibold">{item.price > 0 ? `Spend ${amountText(item.price, item.currency)}? It can’t be undone.` : "Take it? It’s free for you."}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Btn disabled={pending} onClick={() => run(() => buyItem(item.id))}>
            {pending ? "Buying…" : "Yes, buy"}
          </Btn>
          <Btn tone="quiet" disabled={pending} onClick={() => setAsking(false)}>
            Cancel
          </Btn>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Btn className="min-w-[120px]" onClick={() => (setProblem(null), setAsking(true))}>
        {item.price > 0 ? "Buy" : "Get"}
      </Btn>
      {problem ? <Problem text={problem} /> : null}
    </div>
  );
}

function Problem({ text }: { text: string }) {
  return (
    <span role="alert" className="text-[13px] font-semibold text-incorrect">
      {text}
    </span>
  );
}
