"use client";

import { cleanSvg, withSafeFonts } from "./cb-pictures";

/**
 * Turns a drawing cut out of College Board's web page into a picture file. Browser only.
 *
 * Inside a web page a drawing may be written loosely ("clippath" for "clipPath", "&nbsp;"); as a file it
 * has to be strict or it shows nothing. So the browser reads it the way it reads the page, anything that
 * could run or load something is taken out, and it is written back out strictly. `cleanSvg` then checks
 * the result once more. Returns null when no usable drawing is left.
 */
export function drawingFile(raw: string): string | null {
  const doc = new DOMParser().parseFromString(`<!doctype html><body>${raw}</body>`, "text/html");
  const svg = doc.querySelector("svg");
  if (!svg) return null;
  svg.querySelectorAll("script, foreignObject, iframe, object, embed, audio, video, animate, set, a[href]:not([href^='#'])").forEach((el) => {
    // A link keeps what it wraps; everything else goes.
    if (el.tagName.toLowerCase() === "a") el.replaceWith(...el.childNodes);
    else el.remove();
  });
  for (const el of [svg, ...svg.querySelectorAll("*")]) {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase();
      const outside = (name === "href" || name === "xlink:href") && !attr.value.trim().startsWith("#");
      if (name.startsWith("on") || outside || /javascript:|expression\s*\(/i.test(attr.value)) el.removeAttributeNode(attr);
    }
  }
  svg.removeAttribute("class");
  svg.removeAttribute("style");
  return cleanSvg(withSafeFonts(new XMLSerializer().serializeToString(svg)));
}

/** True when the browser can show this file (or address) as a picture. */
export function loadsAsPicture(source: string | Blob): Promise<boolean> {
  return new Promise((resolve) => {
    const url = typeof source === "string" ? source : URL.createObjectURL(source);
    const img = new Image();
    const done = (ok: boolean) => {
      if (typeof source !== "string") URL.revokeObjectURL(url);
      resolve(ok);
    };
    img.onload = () => done(img.naturalWidth > 0 && img.naturalHeight > 0);
    img.onerror = () => done(false);
    img.src = url;
  });
}
