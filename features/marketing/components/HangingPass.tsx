"use client";

import { useEffect, useRef } from "react";
import { LogoMark } from "@/core/design/ui";

/**
 * The closing section's pass (owner request 28 Nov 2026, from the reference video's hanging badge): a
 * QuantumTest pass on a cord. It sways by itself, swings when the page scrolls, and can be grabbed and
 * flung. People who ask for less motion get it still. Only true lines on it: it's free and it's yours.
 */
export function HangingPass({ className = "" }: { className?: string }) {
  const rig = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const r = rig.current;
    const c = card.current;
    const b = box.current;
    if (!r || !c || !b) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      r.style.transform = "rotate(-0.04rad)";
      return;
    }

    let angle = 0.42; // starts swung, so it settles in on arrival
    let speed = 0;
    let target = 0;
    let dragging = false;
    let last = performance.now();
    let raf = 0;
    let visible = false;
    let lastY = window.scrollY;
    let pointerId = -1;

    const pivot = () => {
      const rect = b.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top };
    };
    const step = (now: number) => {
      raf = visible ? requestAnimationFrame(step) : 0;
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      if (dragging) {
        const before = angle;
        angle += (target - angle) * Math.min(1, dt * 16);
        speed = (angle - before) / Math.max(dt, 0.001);
      } else {
        const breeze = Math.sin(now / 1300) * 0.05 + Math.sin(now / 517) * 0.015;
        speed += (-16 * Math.sin(angle) - 1.25 * speed + breeze) * dt;
        angle += speed * dt;
      }
      angle = Math.max(-1.25, Math.min(1.25, angle));
      r.style.transform = `rotate(${angle}rad)`;
      c.style.transform = `rotateY(${Math.max(-0.9, Math.min(0.9, speed * 0.32))}rad)`;
    };
    const run = () => {
      if (visible && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(step);
      }
    };

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      run();
    });
    io.observe(b);

    const onScroll = () => {
      const d = window.scrollY - lastY;
      lastY = window.scrollY;
      if (!dragging) speed += Math.max(-1.6, Math.min(1.6, d * 0.012));
    };
    const aim = (ev: PointerEvent) => {
      const p = pivot();
      target = Math.atan2(-(ev.clientX - p.x), Math.max(20, ev.clientY - p.y));
    };
    const down = (ev: PointerEvent) => {
      dragging = true;
      pointerId = ev.pointerId;
      c.setPointerCapture(ev.pointerId);
      c.style.cursor = "grabbing";
      aim(ev);
    };
    const move = (ev: PointerEvent) => {
      if (dragging && ev.pointerId === pointerId) aim(ev);
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      dragging = false;
      c.style.cursor = "";
      speed = Math.max(-7, Math.min(7, speed));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("pointercancel", up);
    };
  }, []);

  return (
    <div ref={box} className={`fp-pass-box relative ${className}`} aria-hidden="true">
      <div ref={rig} className="absolute left-1/2 top-0 w-0 origin-top">
        {/* The cord: two straps meeting at a clip */}
        <svg className="absolute -left-[22px] top-0 h-[var(--cord)] w-[44px] overflow-visible" viewBox="0 0 44 100" preserveAspectRatio="none">
          <path d="M6 0 L19 100 M38 0 L25 100" stroke="var(--gb-pine)" strokeWidth="5" vectorEffect="non-scaling-stroke" fill="none" strokeLinecap="round" />
        </svg>
        <span className="absolute left-1/2 top-[var(--cord)] h-5 w-7 -translate-x-1/2 -translate-y-1 rounded-[5px] border border-white/30 bg-gradient-to-b from-white/70 to-white/25" />
        <div className="absolute left-0 top-[calc(var(--cord)+12px)] [perspective:900px]">
          <div
            ref={card}
            className="fp-pass relative -ml-[var(--half)] flex h-[var(--pass-h)] w-[var(--pass-w)] cursor-grab touch-none select-none flex-col justify-between overflow-hidden rounded-[18px] p-5"
          >
            <span className="mx-auto -mt-2 block h-2.5 w-14 rounded-full bg-black/60 ring-1 ring-white/10" />
            <div>
              <LogoMark size={46} />
              <p className="mt-4 text-[24px] font-extrabold leading-none tracking-[-0.04em]">QuantumTest</p>
              <p className="mt-1.5 font-mono text-[11px] opacity-55">Pass</p>
            </div>
            <dl className="space-y-1.5 font-mono text-[11px]">
              {[
                ["Holder", "You"],
                ["Access", "Everything"],
                ["Price", "Free"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-t border-white/10 pt-1.5">
                  <dt className="opacity-50">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <div className="flex items-center gap-1.5">
              {["A", "B", "C", "D"].map((l) => (
                <span
                  key={l}
                  className={`flex h-6 w-6 items-center justify-center rounded-full border font-mono text-[10px] ${l === "C" ? "border-transparent bg-pine text-pine-ink" : "border-white/25 opacity-70"}`}
                >
                  {l}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
