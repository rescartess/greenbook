"use client";

import { useEffect, useRef } from "react";
import { useDesign, useDesignSettled } from "@/core/design/theme";
import { AURORA_FRAGMENT, AURORA_VERTEX } from "./winter-aurora";
import { paintStars } from "./stars";

/**
 * Winter, built again from nothing (owner request 16 Dec 2026: "completely rebuild the winter mode ... just
 * like the midnight we have but instead of the earth and stars we will have that sky and mountains and
 * northern lights moving slowly in the background"). The scene behind every Winter page, back to front: the
 * night sky, stars, the northern lights (winter-aurora.ts), a wide snow plain with a low range on the
 * horizon, and the light the northern lights throw on the snow. Second pass the same night (owner: "mountains
 * are too close and the sky looks very close and small, i want to give the illusion of vast sky"): the
 * horizon is low, everything on it is tiny, and the lights are seen in a wider view. The land is our own
 * picture, made by scripts/winter-art/plain.c.
 *
 * Nothing moves (owner, 19 Dec 2026: "dont make santa move, u can make everything static ... make the web
 * smooth, aurora u can make it static"). Anything that moves behind the glass panes makes the browser blur
 * them again on every frame, so the northern lights are drawn once, the stars don't twinkle and Santa no
 * longer flies (his flights are in git history).
 *
 * Night only, like Midnight. Mounted by Shell and the login page; draws nothing in the other designs.
 */
export function WinterScene() {
  const { design } = useDesign();
  if (design !== "winter") return null;
  return <Night />;
}

function Night() {
  const stars = useRef<HTMLCanvasElement>(null);
  const aurora = useRef<HTMLCanvasElement>(null);

  // Night only: keep the page dark while Winter is on (the switch is hidden in this design).
  useEffect(() => {
    const root = document.documentElement;
    const keepDark = () => {
      if (root.getAttribute("data-design") === "winter" && root.getAttribute("data-theme") !== "dark") root.setAttribute("data-theme", "dark");
    };
    keepDark();
    const mo = new MutationObserver(keepDark);
    mo.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-design"] });
    return () => mo.disconnect();
  }, []);

  useEffect(() => (stars.current ? paintStars(stars.current, { reach: 0.79, band: (x, y) => Math.exp(-(((y - (0.75 - x * 0.62)) / 0.24) ** 2)) }) : undefined), []);
  // The northern lights are drawn after a design switch has finished playing, so drawing them can't make it stutter.
  const settled = useDesignSettled();
  useEffect(() => (aurora.current && settled ? paintAurora(aurora.current) : undefined), [settled]);

  return (
    <>
      <div aria-hidden="true" className="wn-scene pointer-events-none fixed inset-0 overflow-hidden">
        <canvas ref={stars} className="absolute inset-0 h-full w-full" />
        {BRIGHT.map(([x, y, s, glow], k) => (
          <span key={k} className="wn-star" style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, opacity: glow }} />
        ))}
        <canvas ref={aurora} className="wn-aurora absolute inset-0 h-full w-full" />
        {/* eslint-disable-next-line @next/next/no-img-element -- a fixed scenery picture in two sizes */}
        <img className="wn-range" alt="" src="/winter/snowfield-2k.webp" srcSet="/winter/snowfield-2k.webp 1920w, /winter/snowfield-4k.webp 3840w" sizes="max(100vw, 1180px)" width={3840} height={740} />
        {/* eslint-disable-next-line @next/next/no-img-element -- laid exactly over the land */}
        <img className="wn-range wn-range-light" alt="" src="/winter/snowfield-light.webp" width={3840} height={740} />
      </div>
    </>
  );
}

/** A few brighter stars (they used to twinkle): left %, top %, size, brightness. */
const BRIGHT: [number, number, number, number][] = [
  [8, 9, 2, 0.8], [19, 22, 1.5, 0.45], [27, 6, 2, 0.7], [36, 17, 1.5, 0.4], [44, 8, 2.5, 0.85], [53, 25, 1.5, 0.5],
  [61, 12, 2, 0.65], [70, 5, 1.5, 0.55], [79, 19, 2, 0.6], [88, 10, 2.5, 0.8], [95, 27, 1.5, 0.4], [13, 38, 1.5, 0.45], [66, 44, 1.5, 0.5], [91, 51, 2, 0.6],
];

/* ---------- Northern lights ---------- */

/**
 * The moment of the northern lights that is shown, in the shader's own time. Always the same, so the sky
 * looks the same on every page and every visit.
 */
const AURORA_MOMENT = 3200;

/**
 * Draws the northern lights once into `cv` (a plain 2D canvas), again only when the window changes size.
 * The shader runs on a canvas of its own that is thrown away afterwards, so nothing keeps the graphics card
 * busy and a lost graphics context can't blank the sky.
 */
function paintAurora(cv: HTMLCanvasElement) {
  let stop = startAurora(cv);
  // A browser may throw a canvas's picture away when memory runs low or the graphics card resets (phones,
  // after switching apps): then everything is set up and drawn again.
  const again = () => {
    stop?.();
    stop = startAurora(cv);
  };
  cv.addEventListener("contextrestored", again);
  return () => {
    stop?.();
    cv.removeEventListener("contextrestored", again);
  };
}

function startAurora(cv: HTMLCanvasElement) {
  const out = cv.getContext("2d");
  if (!out) return;
  const work = document.createElement("canvas");
  const gl = work.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: true });
  if (!gl) return;
  const U: Record<string, WebGLUniformLocation | null> = {};
  try {
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      return s;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, sh(gl.VERTEX_SHADER, AURORA_VERTEX));
    gl.attachShader(program, sh(gl.FRAGMENT_SHADER, AURORA_FRAGMENT));
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const k of ["res", "t"]) U[k] = gl.getUniformLocation(program, k);
  } catch {
    return; // the plain sky stays
  }

  // The lights are soft, so a little under the window's size is enough (sharper on phones, which are small).
  const scale = () => (window.innerWidth >= 900 ? 0.75 : 1);
  let size = "";
  const paint = () => {
    const w = Math.max(1, Math.round(cv.clientWidth * scale()));
    const h = Math.max(1, Math.round(cv.clientHeight * scale()));
    if (`${w}x${h}` === size || gl.isContextLost()) return;
    size = `${w}x${h}`;
    work.width = w;
    work.height = h;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(U.res, w, h);
    gl.uniform1f(U.t, AURORA_MOMENT);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    cv.width = w;
    cv.height = h;
    out.drawImage(work, 0, 0);
    cv.classList.add("on");
  };
  let timer = 0;
  const later = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(paint, 250);
  };
  const ro = new ResizeObserver(later);
  ro.observe(cv);
  paint();
  return () => {
    window.clearTimeout(timer);
    ro.disconnect();
  };
}
