"use client";

import "@fontsource-variable/cormorant-garamond/wght.css";
import "@fontsource-variable/cormorant-garamond/wght-italic.css";
import "@fontsource-variable/unbounded";
import "@fontsource-variable/inter-tight";
import "./event-horizon.css";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { SAT_DATES, satDateLabel, satDay } from "@/core/config/sat-dates";
import { LogoPlate } from "@/core/design/ui";
import { unlockMusic } from "@/core/shell/music";
import { BLACK_HOLE_SHADER, VERTEX_SHADER } from "./event-horizon";

const LOOPS = 3;
// The reel repeats the dates so it can spin a few rounds before it stops.
const REEL = Array.from({ length: SAT_DATES.length * (LOOPS + 1) + 2 }, (_, i) => satDateLabel(SAT_DATES[i % SAT_DATES.length]));

/**
 * The home page (owner request 15 Dec 2026, approved sample https://claude.ai/artifact/NT6PKdyG4cKrBJ5a6rDUNc).
 * A line of light opens into a black hole seen from slightly above; the camera falls in. In the dark the
 * name draws itself and rises into the header (after a white flash as the camera crosses the edge, which fades into the dark), a reel of SAT dates spins and stops on the next one, a live
 * countdown starts, short lines appear one by one, then "Begin the journey". Skip intro and less motion go
 * straight to the end. The black hole is drawn by a WebGL shader (no pictures); without WebGL the page starts
 * at the end.
 */
export function EventHorizon({ beginHref, credit }: { beginHref: string; credit: string }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const q = <T extends Element>(sel: string) => root.querySelector(sel) as T;
    const voidEl = q<HTMLDivElement>(".eh-void");
    const cv = q<HTMLCanvasElement>(".eh-void canvas");
    const skip = q<HTMLButtonElement>(".eh-skip");
    const bloom = q<HTMLDivElement>(".eh-bloom");
    const end = q<HTMLDivElement>(".eh-end");
    const word = q<HTMLHeadingElement>(".eh-word");
    const strip = q<HTMLDivElement>(".eh-strip");
    const reel = q<HTMLDivElement>(".eh-reel");
    const reelwrap = q<HTMLDivElement>(".eh-reelwrap");
    const count = q<HTMLDivElement>(".eh-count");
    const clock = q<HTMLSpanElement>(".eh-clock");
    const lines = Array.from(root.querySelectorAll<HTMLParagraphElement>(".eh-lines p"));
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let target = SAT_DATES.findIndex((s) => satDay(s) > new Date());
    if (target < 0) target = SAT_DATES.length - 1;
    const N = SAT_DATES.length;

    let raf = 0;
    let clockTimer = 0;
    let stage: "void" | "inside" = "void";
    const timers: number[] = [];
    const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));

    // ---------- WebGL ----------
    let gl: WebGLRenderingContext | null = null;
    const U: Record<string, WebGLUniformLocation | null> = {};
    try {
      gl = cv.getContext("webgl", { antialias: false, alpha: false, powerPreference: "high-performance" });
      if (gl) {
        const g = gl;
        const shader = (type: number, src: string) => {
          const s = g.createShader(type)!;
          g.shaderSource(s, src);
          g.compileShader(s);
          if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? "shader");
          return s;
        };
        const pr = g.createProgram()!;
        g.attachShader(pr, shader(g.VERTEX_SHADER, VERTEX_SHADER));
        g.attachShader(pr, shader(g.FRAGMENT_SHADER, BLACK_HOLE_SHADER));
        g.linkProgram(pr);
        g.useProgram(pr);
        g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
        g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
        const loc = g.getAttribLocation(pr, "p");
        g.enableVertexAttribArray(loc);
        g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
        for (const k of ["res", "t", "o1", "o2", "zoom", "spin", "warp", "sf"]) U[k] = g.getUniformLocation(pr, k);
      }
    } catch {
      gl = null;
    }

    // Full screen sharpness (up to 2x); steps down once if the first frames run slow.
    let cap = Math.min(2, window.devicePixelRatio || 1);
    const size = () => {
      cv.width = Math.round(window.innerWidth * cap);
      cv.height = Math.round(window.innerHeight * cap);
      gl?.viewport(0, 0, cv.width, cv.height);
    };
    const ro = new ResizeObserver(size);
    ro.observe(root);
    size();

    // ---------- the fall ----------
    const cl = (x: number) => Math.min(1, Math.max(0, x));
    const seg = (t: number, a: number, b: number) => cl((t - a) / (b - a));
    const outCubic = (x: number) => 1 - Math.pow(1 - x, 3);
    const outBack = (x: number) => 1 + 2.15 * Math.pow(x - 1, 3) + 1.15 * Math.pow(x - 1, 2);
    const LINE = [0.5, 2.1] as const;
    const EYE = [1.8, 3.4] as const;
    const PULL = [5.4, 8.1] as const;
    const FLASH = 7.55; // the white flash as the camera crosses the edge
    const INSIDE = 8.45;
    let start = 0;
    let fN = 0;
    let fT = 0;
    let fPrev = 0;

    const frame = (now: number) => {
      const t = (now - start) / 1000;
      if (fPrev && fN < 40) {
        fT += now - fPrev;
        fN++;
        if (fN === 40 && fT / 40 > 26 && cap > 1) {
          cap = Math.max(1, cap * 0.7);
          size();
        }
      }
      fPrev = now;
      const pi = Math.pow(seg(t, ...PULL), 3);
      if (gl) {
        gl.uniform2f(U.res, cv.width, cv.height);
        gl.uniform1f(U.t, t * (1 + pi * 6));
        gl.uniform1f(U.o1, outCubic(seg(t, ...LINE)));
        gl.uniform1f(U.o2, Math.max(0, outBack(seg(t, ...EYE))));
        gl.uniform1f(U.zoom, Math.pow(40, pi));
        gl.uniform1f(U.spin, 0.55 * pi);
        gl.uniform1f(U.warp, pi);
        gl.uniform1f(U.sf, cl(t / 1.2));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (t >= FLASH && !bloom.classList.contains("go")) bloom.classList.add("go");
      if (t >= INSIDE) {
        inside(false);
        return;
      }
      raf = requestAnimationFrame(frame);
    };

    // ---------- inside ----------
    const inside = (instant: boolean) => {
      cancelAnimationFrame(raf);
      stage = "inside";
      skip.style.opacity = "0";
      later(400, () => (skip.style.display = "none"));
      end.classList.add("on");
      voidEl.style.display = "none";
      if (instant) {
        bloom.style.display = "none";
        word.classList.add("in");
        spinReel(true);
        return;
      }
      // The name draws itself in the middle of the dark, then rises into the header.
      const r = word.getBoundingClientRect();
      const dx = window.innerWidth / 2 - (r.left + r.width / 2);
      const dy = window.innerHeight / 2 - (r.top + r.height / 2);
      const k = window.innerWidth < 500 ? 1.5 : 1.9;
      word.style.transform = `translate(${dx}px,${dy}px) scale(${k})`;
      // The flash fades into the dark, then the name draws itself.
      bloom.classList.add("out");
      later(1400, () => (bloom.style.display = "none"));
      later(1250, () => word.classList.add("in"));
      later(3450, () => {
        word.classList.add("fly");
        word.style.transform = "";
      });
      later(4250, () => spinReel(false));
    };

    const spinReel = (instant: boolean) => {
      const rh = reel.clientHeight / 3;
      const stop = N * LOOPS + target;
      const over = 0.17;
      const place = (pos: number) => (strip.style.transform = `translateY(${(1 - pos) * rh}px)`);
      reelwrap.classList.add("on");
      if (instant) {
        place(stop);
        landed(true);
        return;
      }
      const D = 3800;
      let t0 = 0;
      let last = 0;
      let lastPos = 0;
      const step = (now: number) => {
        if (!t0) t0 = last = now;
        const x = cl((now - t0) / D);
        // 86% of the time: spin past the date by a sixth of a row; then settle back onto it.
        const pos = x < 0.86 ? (stop + over) * (1 - Math.pow(1 - x / 0.86, 4)) : stop + over * Math.pow(1 - (x - 0.86) / 0.14, 3);
        const v = (Math.abs(pos - lastPos) / Math.max(1, now - last)) * 1000;
        lastPos = pos;
        last = now;
        place(pos);
        strip.style.filter = `blur(${Math.min(7, v * 0.09).toFixed(2)}px)`;
        if (x < 1) raf = requestAnimationFrame(step);
        else {
          strip.style.filter = "none";
          landed(false);
        }
      };
      place(0);
      raf = requestAnimationFrame(step);
    };

    const landed = (instant: boolean) => {
      runClock(SAT_DATES[target]);
      const show = (el: Element, ms: number) => (instant ? el.classList.add("on") : later(ms, () => el.classList.add("on")));
      show(count, 300);
      lines.forEach((p, i) => show(p, 1400 + i * 1100 + (i === lines.length - 1 ? 300 : 0)));
      if (instant) end.classList.add("done");
      else later(1400 + lines.length * 1100 + 900, () => end.classList.add("done"));
    };

    // Days, hours, minutes and seconds to 7:45 a.m. local time on test day.
    const runClock = (iso: string) => {
      const pad = (n: number) => String(n).padStart(2, "0");
      const draw = () => {
        let ms = Math.max(0, satDay(iso).getTime() - Date.now());
        const d = Math.floor(ms / 864e5);
        ms -= d * 864e5;
        const parts: [string, string][] = [
          [String(d), "days"],
          [pad(Math.floor(ms / 36e5)), "hours"],
          [pad(Math.floor((ms % 36e5) / 6e4)), "minutes"],
          [pad(Math.floor((ms % 6e4) / 1e3)), "seconds left"],
        ];
        clock.replaceChildren(
          ...parts.flatMap(([n, unit], i) => {
            const b = document.createElement("b");
            b.textContent = n;
            return [b, document.createTextNode(` ${unit}${i < parts.length - 1 ? " " : ""}`)];
          }),
        );
      };
      draw();
      window.clearInterval(clockTimer);
      clockTimer = window.setInterval(draw, 1000);
    };

    const onSkip = () => {
      if (stage === "void") inside(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSkip();
    };
    skip.addEventListener("click", onSkip);
    window.addEventListener("keydown", onKey);

    if (reduce || !gl) inside(true);
    else {
      start = performance.now();
      raf = requestAnimationFrame(frame);
    }

    return () => {
      cancelAnimationFrame(raf);
      timers.forEach((id) => window.clearTimeout(id));
      window.clearInterval(clockTimer);
      ro.disconnect();
      skip.removeEventListener("click", onSkip);
      window.removeEventListener("keydown", onKey);
      // The WebGL context is left alone: React may start this effect again on the same canvas.
    };
  }, []);

  return (
    <div ref={rootRef} className="eh">
      <div className="eh-void" aria-hidden="true">
        <canvas />
      </div>
      <div className="eh-bloom" aria-hidden="true" />
      <button type="button" className="eh-skip">
        Skip intro
      </button>

      <div className="eh-end">
        <div className="eh-page">
          <header className="eh-top">
            <h1 className="eh-word" aria-label="QuantumTest">
              <svg className="eh-box" aria-hidden="true">
                <rect x="0" y="0" width="100%" height="100%" rx="3" pathLength={1} vectorEffect="non-scaling-stroke" />
              </svg>
              <span aria-hidden="true">
                <LogoPlate bare className="eh-name" />
              </span>
            </h1>
            <Link href="/login" className="eh-signin" onClick={unlockMusic}>
              Sign in
            </Link>
          </header>

          <main className="eh-mid">
            <p className="sr-only">Free SAT practice with a Bluebook-style test screen. Adaptive full tests, practice by topic, every mistake saved.</p>
            <div className="eh-reelwrap">
              <p className="eh-label" aria-hidden="true">
                NEXT SAT
              </p>
              <div className="eh-reel" aria-hidden="true">
                <div className="eh-strip">
                  {REEL.map((label, i) => (
                    <div key={i}>{label}</div>
                  ))}
                </div>
              </div>
              <span className="eh-rule a" />
              <span className="eh-rule b" />
            </div>
            <div className="eh-count">
              <i aria-hidden="true" />
              <span className="eh-clock" />
            </div>
            <div className="eh-lines">
              <p>No one knows what&rsquo;s inside.</p>
              <p>Not Einstein. Not Hawking.</p>
              <p>Yet every mystery has an answer.</p>
              <p className="eh-ask">Want to find out?</p>
            </div>
          </main>

          <footer className="eh-foot">
            <Link href={beginHref} className="eh-go" onClick={unlockMusic}>
              Begin the journey
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M3 8h10M9 4l4 4-4 4" />
              </svg>
            </Link>
            <p className="eh-legal">
              SAT is a registered trademark of the College Board, which is not affiliated with QuantumTest. SQB topics: {credit} ·{" "}
              <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link>
            </p>
          </footer>
        </div>
      </div>
    </div>
  );
}
