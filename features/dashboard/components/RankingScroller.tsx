"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Pixels per second the list drifts down on its own. */
const SPEED = 14;
/** How quickly the drift eases in and out (ms to reach about two thirds of the change). */
const EASE_MS = 350;
/** After the student scrolls or touches, wait this long before drifting again. */
const REST_MS = 2500;
/** While the pointer moves over the list it waits; this long after the pointer stops, it drifts again. */
const POINTER_REST_MS = 4000;
/** Pause at the bottom and at the top before turning around. */
const HOLD_MS = 2500;
/** How long the glide back to the top takes. */
const RETURN_MS = 1400;

/**
 * The leaderboard's scroll box (owner requests 27 Nov 2026: scroll by hand, smooth motion, and no
 * wrap-around: first place stays on top, the rest are below it). A real scroll area: wheel,
 * trackpad, touch and keys are the browser's own. When `moving`, it drifts down on its own to the
 * last place, waits, glides back to the top, waits, and starts again. It never loops past the end.
 *
 * Smoothness: one step per screen refresh (60, 120, 144 Hz alike), moved by elapsed time; whole
 * pixels go to scrollTop and the leftover fraction is a GPU transform, so a slow drift glides.
 * The drift never writes while the student scrolls (momentum included). It pauses while the
 * pointer moves over it, for a moment after a scroll, click or tap, and while a name has keyboard focus. It
 * sleeps off screen, in a hidden tab, and with reduced motion on.
 *
 * Zoom (fixed 4 Dec 2026, owner: "sometimes randomly stopping, like when I change the size of the
 * screen using command plus"): when the page is zoomed, or the screen's scale isn't a whole number,
 * the browser keeps scroll positions on its own half and third pixels, so the 37 we write reads back
 * as 36.67. The drift used to take that for the student scrolling and rested 2.5 s after every one
 * of its own steps, which looked like a stop. Now it remembers what the browser really kept
 * (`kept`) and compares with that. And a pointer that only rests on the list no longer holds it
 * for good: the pause lasts while the pointer moves over the list and 4 s after it stops (it used
 * to last until the pointer left, so a pointer parked there, or a list that slid under a still
 * pointer after a zoom, looked like a dead leaderboard).
 */
export function RankingScroller({ moving, className, children }: { moving: boolean; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    const list = inner.current;
    if (!el || !list || !moving) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let max = 0;
    let pos = 0;
    let speed = 0;
    let last = 0;
    let frame = 0;
    let restUntil = 0;
    let onScreen = true;
    let shift = 0;
    // Where the browser really put the list after our last write (not always the whole pixel we asked for).
    let kept = el.scrollTop;
    // The whole pixel we last asked for (-1: ask again).
    let asked = -1;
    // "down": drifting toward the end; "hold": waiting (holdUntil), then `next`; "back": gliding to the top.
    let phase: "down" | "hold" | "back" = "down";
    let next: "down" | "back" = "back";
    let holdUntil = 0;
    let backFrom = 0;
    let backStart = 0;

    const setShift = (px: number) => {
      if (px === shift) return;
      shift = px;
      list.style.transform = px ? `translate3d(0, ${-px}px, 0)` : "";
    };
    const place = () => {
      const whole = Math.floor(pos);
      if (whole !== asked) {
        el.scrollTop = whole;
        asked = whole;
        kept = el.scrollTop;
      }
      // The rest of the way (the fraction, plus whatever the browser rounded off) is a transform.
      setShift(Math.round((pos - kept) * 100) / 100);
    };
    const measure = () => {
      max = Math.max(0, el.scrollHeight - el.clientHeight);
      if (pos > max) pos = max;
    };
    const hold = (then: "down" | "back", now: number) => {
      phase = "hold";
      next = then;
      holdUntil = now + HOLD_MS;
      speed = 0;
    };

    const tick = (now: number) => {
      frame = 0;
      const dt = last ? Math.min(now - last, 64) : 16;
      last = now;
      // Keyboard focus inside pauses it (a name being tabbed to must not slide away). A mouse click or
      // tap leaves focus on the name it hit; that must not freeze the drift for good (fixed 2 Dec 2026).
      const focused = document.activeElement;
      // It also waits while a design switch plays: any movement on the page makes the browser draw the whole
      // new design (with its glass) again on every frame of the switch (owner, 20 Dec 2026: "lagging soooo much").
      const busy =
        now < restUntil ||
        (el.contains(focused) && Boolean(focused?.matches(":focus-visible"))) ||
        document.documentElement.hasAttribute("data-qt-fx");

      if (!busy && max > 0) {
        if (phase === "hold" && now >= holdUntil) {
          if (next === "back") {
            phase = "back";
            backFrom = pos;
            backStart = now;
          } else phase = "down";
        }
        if (phase === "down") {
          speed += (SPEED - speed) * (1 - Math.exp(-dt / EASE_MS));
          pos = Math.min(max, pos + (speed * dt) / 1000);
          place();
          if (pos >= max) hold("back", now);
        } else if (phase === "back") {
          const t = Math.min(1, (now - backStart) / RETURN_MS);
          const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; // ease in and out
          pos = backFrom * (1 - eased);
          place();
          if (t >= 1) hold("down", now);
        }
      } else if (phase === "down") {
        speed = 0;
      }
      start();
    };
    const start = () => {
      if (!frame && onScreen && document.visibilityState === "visible") frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    };

    const rest = () => {
      restUntil = performance.now() + REST_MS;
      speed = 0;
    };
    const onScroll = () => {
      // Our own writes land on `kept`; anything else is the student (or their momentum).
      if (Math.abs(el.scrollTop - kept) < 0.5) return;
      rest();
      setShift(0);
      pos = el.scrollTop;
      kept = pos;
      asked = -1;
      // Carry on from where they left it: down from here, or back up if they parked at the end.
      if (pos >= max - 1) hold("back", performance.now());
      else phase = "down";
    };
    const onPointer = () => {
      restUntil = Math.max(restUntil, performance.now() + POINTER_REST_MS);
      speed = 0;
    };
    const onVisible = () => (document.visibilityState === "visible" ? start() : stop());

    // After a zoom or a resize the sizes change, and so does the pixel the browser keeps.
    const remeasure = () => {
      measure();
      kept = el.scrollTop;
      asked = -1;
    };
    const sizes = new ResizeObserver(remeasure);
    sizes.observe(list);
    sizes.observe(el);
    const seen = new IntersectionObserver(([entry]) => {
      onScreen = Boolean(entry?.isIntersecting);
      if (onScreen) start();
      else stop();
    });
    seen.observe(el);

    measure();
    hold("down", performance.now()); // a moment at the top first
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("wheel", rest, { passive: true });
    el.addEventListener("touchstart", rest, { passive: true });
    el.addEventListener("pointerdown", rest, { passive: true });
    el.addEventListener("keydown", rest);
    el.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("visibilitychange", onVisible);
    start();

    return () => {
      stop();
      sizes.disconnect();
      seen.disconnect();
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("wheel", rest);
      el.removeEventListener("touchstart", rest);
      el.removeEventListener("pointerdown", rest);
      el.removeEventListener("keydown", rest);
      el.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVisible);
      list.style.transform = "";
    };
  }, [moving]);

  return (
    <div
      ref={box}
      tabIndex={0}
      aria-label="Leaderboard, scrollable"
      className={`fp-ticker-end fp-scroll-quiet relative overflow-y-auto overscroll-contain focus:outline-none ${className ?? ""}`}
    >
      <div ref={inner} className="fp-glide">
        {children}
      </div>
    </div>
  );
}
