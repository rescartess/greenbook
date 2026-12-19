"use client";

import { useEffect } from "react";

/**
 * Liquid glass (owner request 16 Dec 2026: "everywhere will have liquid glass apple effects"). The glass
 * itself is CSS (globals.css, "Liquid glass"), used by Winter and Strawberry. This adds what CSS can't do alone: the edges of a pane bend
 * what is behind them, like a thick piece of glass. Each pane gets an SVG filter with a small picture that
 * says how far to push every pixel. Only browsers that can use an SVG filter behind an element do this
 * (Chrome, Edge); others show the same glass without the bend. Skipped on small screens, on weak computers
 * and for more than a dozen panes, and dropped whenever `data-glass-plain` is on `<html>` (nothing sets it
 * since Winter's sky stopped moving, 19 Dec 2026).
 */
const PANES = ".gb-colors aside[data-side-menu], .gb-colors main .rp-card:not(.qt-ember), .gb-colors main section.bg-paper:not(.qt-ember)";
const MOST = 12;
const NS = "http://www.w3.org/2000/svg";

/** How far to push each pixel: nothing in the middle, more and more towards the rounded edge. */
function bendMap(w: number, h: number, radius: number, band: number): string {
  const k = 2; // one map pixel for two screen pixels
  const mw = Math.max(2, Math.round(w / k));
  const mh = Math.max(2, Math.round(h / k));
  const cv = document.createElement("canvas");
  cv.width = mw;
  cv.height = mh;
  const g = cv.getContext("2d");
  if (!g) return "";
  const img = g.createImageData(mw, mh);
  for (let y = 0; y < mh; y++)
    for (let x = 0; x < mw; x++) {
      const X = (x + 0.5) * k - w / 2;
      const Y = (y + 0.5) * k - h / 2;
      const qx = Math.abs(X) - (w / 2 - radius);
      const qy = Math.abs(Y) - (h / 2 - radius);
      const ox = Math.max(qx, 0);
      const oy = Math.max(qy, 0);
      const len = Math.hypot(ox, oy);
      const inside = radius - len - Math.min(Math.max(qx, qy), 0); // distance to the edge
      let nx = 0;
      let ny = 0;
      if (len > 0.001) {
        nx = (ox / len) * Math.sign(X);
        ny = (oy / len) * Math.sign(Y);
      } else if (qx > qy) nx = Math.sign(X);
      else ny = Math.sign(Y);
      const u = Math.min(1, Math.max(0, 1 - inside / band));
      const push = u * u * u; // like the rounded rim of a lens
      const i = (y * mw + x) * 4;
      img.data[i] = 128 - nx * push * 127;
      img.data[i + 1] = 128 - ny * push * 127;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return cv.toDataURL("image/png");
}

export function GlassLens() {
  useEffect(() => {
    const root = document.documentElement;
    const chromium = "chrome" in window && CSS.supports("backdrop-filter", "url(#x) blur(1px)");
    const strong = (navigator.hardwareConcurrency ?? 4) >= 8 && window.innerWidth >= 1024;
    if (!chromium || !strong || window.matchMedia("(prefers-reduced-transparency: reduce)").matches) return;

    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.style.position = "absolute";
    document.body.appendChild(svg);

    type Pane = { filter: SVGFilterElement; size: string };
    const panes = new Map<HTMLElement, Pane>();
    let count = 0;
    let timer = 0;

    const dress = (el: HTMLElement) => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w < 60 || h < 40 || w * h > 2_400_000) return;
      const size = `${w}x${h}`;
      const have = panes.get(el);
      if (have?.size === size) return;
      const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
      const map = bendMap(w, h, radius, 26);
      if (!map) return;
      have?.filter.remove();
      const id = `wn-lens-${++count}`;
      const f = document.createElementNS(NS, "filter");
      const set = (node: Element, attrs: Record<string, string>) => Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
      set(f, { id, x: "0", y: "0", width: String(w), height: String(h), filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" });
      const image = document.createElementNS(NS, "feImage");
      set(image, { href: map, x: "0", y: "0", width: String(w), height: String(h), preserveAspectRatio: "none", result: "map" });
      const push = document.createElementNS(NS, "feDisplacementMap");
      set(push, { in: "SourceGraphic", in2: "map", scale: "64", xChannelSelector: "R", yChannelSelector: "G" });
      f.append(image, push);
      svg.appendChild(f);
      el.style.setProperty("--wn-lens", `url(#${id})`);
      el.setAttribute("data-lens", "");
      panes.set(el, { filter: f, size });
      watch.observe(el);
    };
    const undress = (el: HTMLElement) => {
      panes.get(el)?.filter.remove();
      panes.delete(el);
      watch.unobserve(el);
      el.style.removeProperty("--wn-lens");
      el.removeAttribute("data-lens");
    };
    const look = () => {
      if (root.hasAttribute("data-glass-plain")) {
        [...panes.keys()].forEach(undress);
        return;
      }
      const found = [...document.querySelectorAll<HTMLElement>(PANES)];
      for (const el of panes.keys()) if (!found.includes(el)) undress(el);
      if (found.length > MOST) found.length = MOST;
      found.forEach(dress);
    };
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(look, 120);
    };
    const watch = new ResizeObserver(soon);
    const changes = new MutationObserver(soon);
    changes.observe(document.body, { childList: true, subtree: true });
    const plain = new MutationObserver(soon);
    plain.observe(root, { attributes: true, attributeFilter: ["data-glass-plain"] });
    look();
    return () => {
      window.clearTimeout(timer);
      changes.disconnect();
      plain.disconnect();
      [...panes.keys()].forEach(undress);
      watch.disconnect();
      svg.remove();
    };
  }, []);
  return null;
}
