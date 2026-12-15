"use client";

import { useEffect, useRef, type RefObject } from "react";
import { useDesign } from "@/core/design/theme";

/**
 * Winter's moving tabs (owner request 16 Dec 2026: "when im moving my mouse on the dashboard tabs there is
 * this icy thing following me ... and when i click, the clicked tab icon doesnt just disappear and appear,
 * it actually moves up and down"). Two pieces lie under the tabs of `nav`:
 * - a pane of frosted ice that glides to the tab under the pointer and fades when the pointer leaves;
 * - the lit tab with snow on top, which slides to a tab as soon as it is clicked, before the page is there.
 * The edge in front moves first and the edge behind catches up, so they stretch like a drop of water. The
 * tabs are found by `data-tab`; the open one has `aria-current="page"`. Looks are in globals.css ("wn-ice").
 */
export function NavIce({ nav, path }: { nav: RefObject<HTMLElement | null>; path: string | undefined }) {
  const { design } = useDesign();
  if (design !== "winter") return null;
  return <Ice nav={nav} path={path} />;
}

type Box = { left: number; top: number; right: number; bottom: number };

function Ice({ nav, path }: { nav: RefObject<HTMLElement | null>; path: string | undefined }) {
  const hover = useRef<HTMLSpanElement>(null);
  const lit = useRef<HTMLSpanElement>(null);
  const refresh = useRef<() => void>(() => {});

  useEffect(() => {
    const box = nav.current;
    const ice = hover.current;
    const on = lit.current;
    if (!box || !ice || !on) return;
    const tabs = () => [...box.querySelectorAll<HTMLElement>("[data-tab]")];
    const where = (el: HTMLElement): Box => ({ left: el.offsetLeft, top: el.offsetTop, right: box.clientWidth - el.offsetLeft - el.offsetWidth, bottom: box.clientHeight - el.offsetTop - el.offsetHeight });

    const place = (piece: HTMLElement, el: HTMLElement, glide: boolean) => {
      const to = where(el);
      const from = Number(piece.dataset.top ?? to.top) + Number(piece.dataset.left ?? to.left);
      piece.dataset.way = !glide ? "jump" : to.top + to.left >= from ? "on" : "back";
      piece.dataset.top = String(to.top);
      piece.dataset.left = String(to.left);
      if (!glide) void piece.offsetWidth; // the jump must not be animated
      for (const k of ["left", "top", "right", "bottom"] as const) piece.style[k] = `${to[k]}px`;
      if (!glide) void piece.offsetWidth;
    };

    let chosen: HTMLElement | null = null; // clicked, its page still on the way
    let undo = 0;
    const light = (el: HTMLElement | null, glide: boolean) => {
      for (const t of tabs()) t.toggleAttribute("data-lit", t === el);
      on.toggleAttribute("data-show", !!el);
      if (el) place(on, el, glide && on.dataset.top !== undefined);
    };
    const open = () => tabs().find((t) => t.getAttribute("aria-current") === "page") ?? null;
    const settle = (glide: boolean) => light(chosen ?? open(), glide);

    let under: HTMLElement | null = null;
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const el = (e.target as Element).closest<HTMLElement>("[data-tab]");
      if (el) {
        ice.style.setProperty("--wn-x", `${e.clientX - el.getBoundingClientRect().left}px`);
        if (el !== under) place(ice, el, under !== null);
        under = el;
        ice.setAttribute("data-show", "");
      }
    };
    const leave = () => {
      under = null;
      ice.removeAttribute("data-show");
    };
    const click = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const el = (e.target as Element).closest<HTMLElement>("[data-tab]");
      if (!el) return;
      chosen = el;
      settle(true);
      window.clearTimeout(undo);
      undo = window.setTimeout(() => {
        chosen = null;
        settle(true);
      }, 8000); // a page that never came
    };
    refresh.current = () => {
      chosen = null;
      window.clearTimeout(undo);
      settle(true);
    };
    settle(false);
    box.addEventListener("pointermove", move, { passive: true });
    box.addEventListener("pointerleave", leave);
    box.addEventListener("click", click);
    const ro = new ResizeObserver(() => settle(false));
    ro.observe(box);
    return () => {
      window.clearTimeout(undo);
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerleave", leave);
      box.removeEventListener("click", click);
      ro.disconnect();
      for (const t of tabs()) t.removeAttribute("data-lit");
    };
  }, [nav]);

  // The new page is open: the lit tab belongs to it (also after the Back button).
  useEffect(() => refresh.current(), [path]);

  return (
    <>
      <span ref={hover} aria-hidden="true" className="wn-ice wn-ice-hover" />
      <span ref={lit} aria-hidden="true" className="wn-ice wn-ice-lit" />
    </>
  );
}
