"use client";

import { useEffect, useRef } from "react";
import { blowAway, COLUMN, deposit, dust, followFloor, heightAt, makePile, makeShakeDetector, resize, settle, sweep, total, type Pile, type PileFall } from "./snow-physics";

/**
 * Winter design snow you can touch (owner request 30 Nov 2026): flakes drift away from the pointer or
 * a finger, land and pile up along the bottom, and the pile can be pushed left or right with the
 * pointer. Snow pushed off either edge is gone; a quick back-and-forth shake over the pile blows it
 * all away. When the bottom of the screen drops (on phones the browser's toolbar slides away while
 * scrolling), the pile is left behind for a moment and falls after it, like snow on a hand pulled
 * down; when the bottom rises, the pile rises with it.
 *
 * Safe for the page underneath: the canvas never takes clicks or taps (`pointer-events: none`), the
 * listeners only watch (passive, never cancel anything), and the pile stops at the side menu on
 * laptops and sits on top of the tab bar on phones, so it never lies over a menu button.
 * It runs only in the Winter design, only while the page is visible, and not at all for people who
 * ask for less motion.
 */

type Flake = { x: number; y: number; r: number; fall: number; vx: number; vy: number; phase: number; speed: number; sway: number; alpha: number };

/** The pile, kept while the student moves between pages. */
let saved: { pile: Pile; width: number } | null = null;

const REACH = 110; // how far the pointer pushes flakes, in pixels

export function Snowfall() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const root = document.documentElement;
    const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let raf = 0;
    let running = false;
    let last = 0;
    let W = 0;
    let H = 0;
    let dpr = 1;
    let floor = 0;
    let fall: PileFall = { y: 0, v: 0 };
    let bar: HTMLElement | null = null;
    let wall = 0;
    let maxH = 20;
    let pile: Pile = makePile(1, 1);
    const flakes: Flake[] = [];
    let snow = "#ffffff";
    let edge = "rgba(40, 80, 130, 0.28)";
    let clearing = 0;
    const pointer = { x: -1e4, y: -1e4, vx: 0, vy: 0, t: -1e4 };
    const shaken = makeShakeDetector();

    const spawn = (anywhere: boolean): Flake => {
      const r = 1.4 + Math.random() * 2.6;
      return {
        x: Math.random() * W,
        y: anywhere ? Math.random() * floor : -8 - Math.random() * 60,
        r,
        fall: 24 + Math.random() * 34 + r * 3,
        vx: 0,
        vy: 0,
        phase: Math.random() * Math.PI * 2,
        speed: (Math.PI * 2) / (3 + Math.random() * 4),
        sway: 6 + Math.random() * 10,
        alpha: 0.4 + Math.random() * 0.45,
      };
    };

    const readColors = () => {
      const cs = getComputedStyle(canvas);
      snow = cs.getPropertyValue("--wm-snow").trim() || "#ffffff";
      edge = cs.getPropertyValue("--wm-snow-edge").trim() || "rgba(40, 80, 130, 0.28)";
    };

    /** Top of the phone tab bar, or the bottom of the screen. Read every frame: it moves while scrolling on phones. */
    const floorNow = () => {
      const r = bar?.isConnected ? bar.getBoundingClientRect() : null;
      return r && r.width > 0 && r.height > 0 ? r.top : window.innerHeight;
    };

    /** Where the floor and the side menu are, how big the canvas is. */
    const measure = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      // The canvas is as tall as the screen gets with the browser's toolbars hidden, so it never
      // stretches while they slide; the pile is drawn wherever the bottom of the screen really is.
      H = Math.max(window.innerHeight, Math.round(canvas.getBoundingClientRect().height));
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      bar = document.querySelector<HTMLElement>("[data-snow-floor]");
      floor = floorNow();
      const side = document.querySelector<HTMLElement>("[data-snow-wall]")?.getBoundingClientRect();
      wall = side && side.width > 0 && side.height > 0 ? side.right : 0;
      maxH = W < 640 ? 14 : 22;
      const width = Math.max(1, W - wall);
      if (!saved) {
        const fresh = makePile(width, maxH);
        dust(fresh, W < 640 ? 2.5 : 3.5);
        saved = { pile: fresh, width };
      } else if (saved.width !== width || saved.pile.max !== maxH) {
        saved = { pile: resize(saved.pile, width, maxH), width };
      }
      pile = saved.pile;
      const count = W < 640 ? 16 : 30;
      while (flakes.length < count) flakes.push(spawn(true));
      flakes.length = count;
      readColors();
    };

    const frame = (now: number) => {
      if (!running) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const pushing = now - pointer.t < 260;
      floor = floorNow();
      const step = followFloor(fall, floor, dt);
      fall = { y: step.y, v: step.v };
      // A hard landing spreads the pile a little.
      if (step.landed > 300) for (let k = 0; k < 6; k++) settle(pile);
      const base = fall.y;
      const damp = Math.exp(-1.8 * dt);

      for (const f of flakes) {
        if (pushing) {
          const dx = f.x - pointer.x;
          const dy = f.y - pointer.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < REACH * REACH) {
            const d = Math.sqrt(d2) || 1;
            const k = (1 - d / REACH) ** 2;
            f.vx += ((dx / d) * 1100 * k + pointer.vx * 0.5 * k) * dt;
            f.vy += ((dy / d) * 1100 * k + pointer.vy * 0.5 * k) * dt;
          }
        }
        f.vx = Math.max(-700, Math.min(700, f.vx * damp));
        f.vy = Math.max(-500, Math.min(500, f.vy * damp));
        f.phase += f.speed * dt;
        f.x += (f.vx + Math.cos(f.phase) * f.sway * f.speed) * dt;
        f.y += (f.fall + f.vy) * dt;
        if (f.x < -12) f.x += W + 24;
        else if (f.x > W + 12) f.x -= W + 24;
        if (f.y < -60) f.y = -60;
        const onPile = f.x >= wall;
        const ground = base - (onPile ? heightAt(pile, f.x - wall) : 0);
        if (f.y + f.r >= ground) {
          if (onPile && clearing === 0) deposit(pile, f.x - wall, Math.PI * f.r * f.r * 2.5);
          Object.assign(f, spawn(false));
        }
      }

      if (clearing > 0) {
        blowAway(pile);
        clearing -= 1;
      }
      settle(pile);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = snow;
      ctx.strokeStyle = edge;
      ctx.lineWidth = 0.6;
      for (const f of flakes) {
        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (total(pile) > 0.5) {
        const h = pile.heights;
        ctx.beginPath();
        ctx.moveTo(wall, base + 1);
        for (let i = 0; i < h.length; i++) ctx.lineTo(wall + i * COLUMN, base - h[i]);
        ctx.lineTo(W, base - h[h.length - 1]);
        ctx.lineTo(W, base + 1);
        ctx.closePath();
        ctx.globalAlpha = 0.97;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        for (let i = 0; i < h.length; i++) {
          const x = wall + i * COLUMN;
          if (i === 0) ctx.moveTo(x, base - h[i]);
          else ctx.lineTo(x, base - h[i]);
        }
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      raf = requestAnimationFrame(frame);
    };

    const active = () => root.getAttribute("data-design") === "winter" && !lessMotion.matches && document.visibilityState === "visible";
    const sync = () => {
      if (active() && !running) {
        measure();
        fall = { y: floor, v: 0 };
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(frame);
      } else if (!active() && running) {
        running = false;
        cancelAnimationFrame(raf);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    /** The pointer or a finger moved. Only watches: never stops a click, a tap or a scroll. */
    const moved = (x: number, y: number) => {
      const now = performance.now();
      const gap = now - pointer.t;
      const dx = gap < 120 ? x - pointer.x : 0;
      const dy = gap < 120 ? y - pointer.y : 0;
      if (gap < 120 && gap > 0) {
        pointer.vx = pointer.vx * 0.5 + ((dx / gap) * 1000) * 0.5;
        pointer.vy = pointer.vy * 0.5 + ((dy / gap) * 1000) * 0.5;
      } else {
        pointer.vx = 0;
        pointer.vy = 0;
      }
      pointer.x = x;
      pointer.y = y;
      pointer.t = now;
      if (!running || dx === 0) return;
      const nearPile = x >= wall && y >= fall.y - maxH - 36 && y <= fall.y + 10;
      if (!nearPile) return;
      sweep(pile, x - wall, dx);
      if (shaken(dx, now) && total(pile) > 1) clearing = 50;
    };
    const onPointer = (e: PointerEvent) => moved(e.clientX, e.clientY);
    const onTouch = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) moved(t.clientX, t.clientY);
    };

    let measuring = 0;
    const onResize = () => {
      cancelAnimationFrame(measuring);
      measuring = requestAnimationFrame(() => running && measure());
    };
    const observer = new MutationObserver(() => {
      sync();
      if (running) requestAnimationFrame(readColors);
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-design", "data-theme"] });
    const opts: AddEventListenerOptions = { passive: true };
    window.addEventListener("pointermove", onPointer, opts);
    window.addEventListener("pointerdown", onPointer, opts);
    window.addEventListener("touchstart", onTouch, opts);
    window.addEventListener("touchmove", onTouch, opts);
    window.addEventListener("resize", onResize, opts);
    document.addEventListener("visibilitychange", sync);
    lessMotion.addEventListener("change", sync);
    // The side menu and tab bar may arrive a little later (they load separately); measure again then.
    const remeasure = window.setTimeout(() => running && measure(), 800);
    sync();

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(measuring);
      window.clearTimeout(remeasure);
      observer.disconnect();
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("touchstart", onTouch);
      window.removeEventListener("touchmove", onTouch);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", sync);
      lessMotion.removeEventListener("change", sync);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="wm-only wm-snowfall pointer-events-none fixed top-0 left-0 h-lvh w-full" />;
}
