"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

/*
 * The browser's own full screen (no tabs, no address bar), shared by the test, practice, review and mistakes
 * screens. Older Safari only knows the webkit names; iPhones can't do it at all.
 */

type FullscreenDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type FullscreenEl = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

function subscribe(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  document.addEventListener("webkitfullscreenchange", onChange);
  return () => {
    document.removeEventListener("fullscreenchange", onChange);
    document.removeEventListener("webkitfullscreenchange", onChange);
  };
}
const isSupported = () => {
  const d = document as FullscreenDoc;
  return Boolean(d.fullscreenEnabled || d.webkitFullscreenEnabled);
};
const isOn = () => {
  const d = document as FullscreenDoc;
  return Boolean(d.fullscreenElement || d.webkitFullscreenElement);
};

/** The browser may refuse (for example inside an embedded page); then nothing else changes. */
function quietly(act: () => Promise<void> | void | undefined) {
  try {
    act()?.catch(() => {});
  } catch {
    // Refused: the page simply stays as it is.
  }
}

/** Call it straight from a click: browsers only allow full screen right after one. */
export function enterFullscreen() {
  const el = document.documentElement as FullscreenEl;
  if (!isSupported() || isOn()) return;
  quietly(() => (el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen?.()));
}

export function exitFullscreen() {
  const d = document as FullscreenDoc;
  if (!isOn()) return;
  quietly(() => (d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.()));
}

/** Whether this browser can go full screen, and whether it is now. */
export function useFullscreen(): { supported: boolean; on: boolean } {
  const supported = useSyncExternalStore(subscribe, isSupported, () => false);
  const on = useSyncExternalStore(subscribe, isOn, () => false);
  return { supported, on };
}

/** Esc leaves full screen first. Some browsers also pass that same key press on to the page. */
const SAME_PRESS_MS = 400;

/**
 * For a screen that opens over the whole window (review, mistakes): the page behind it doesn't scroll, and Esc
 * closes it. In full screen the first Esc only leaves full screen, and an open question map or enlarged picture
 * (`data-esc-first`) closes before the screen does. Closing the screen also ends the full screen it was using,
 * unless the student was already in full screen before it opened.
 */
export function useWindowScreen(onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const wasOn = isOn();
    let leftAt = -Infinity;
    const unsubscribe = subscribe(() => {
      if (!isOn()) leftAt = performance.now();
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || isOn() || performance.now() - leftAt < SAME_PRESS_MS) return;
      if (document.querySelector("[data-esc-first]")) return;
      close.current();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      unsubscribe();
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      if (!wasOn) exitFullscreen();
    };
  }, []);
}
