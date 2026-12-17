"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { questionImageDensity, questionImageUrl } from "./image";

/**
 * A question's picture, shown the way Bluebook shows figures (owner approved 30 Nov 2026): at its own
 * size, centered, never stretched to the column; on a white card, so it also reads in dark mode;
 * a click or tap opens it large, and Esc, a click or the Close button puts it back.
 */
export function QuestionPicture({
  path,
  alt = "Table or graph for this question",
}: {
  path: string;
  alt?: string;
}) {
  const [large, setLarge] = useState(false);
  const url = questionImageUrl(path);

  useEffect(() => {
    if (!large) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLarge(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [large]);

  return (
    <>
      <button
        type="button"
        onClick={() => setLarge(true)}
        aria-label="Enlarge the picture"
        className="mx-auto mb-6 block max-w-full cursor-zoom-in rounded-md bg-white p-1.5"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- stored pictures of any size; no resizing service needed */}
        <img
          src={url}
          srcSet={`${url} ${questionImageDensity(path)}x`}
          alt={alt}
          className="block h-auto max-w-full"
          loading="eager"
        />
      </button>
      {/* Drawn on the page itself: the question sits in a size container, which would trap a fixed layer inside it. */}
      {large
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Picture, enlarged"
              data-esc-first
              className="fixed inset-0 z-[70] flex cursor-zoom-out flex-col items-center justify-center gap-3 bg-black/75 p-4 font-sans"
              onClick={() => setLarge(false)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- the same stored picture, at full size */}
              <img
                src={url}
                alt={alt}
                className="max-h-[calc(100%-56px)] max-w-full rounded-md bg-white object-contain p-2"
              />
              <button
                type="button"
                autoFocus
                className="rounded-full bg-white px-5 py-2 text-[15px] font-bold text-black"
              >
                Close
              </button>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
