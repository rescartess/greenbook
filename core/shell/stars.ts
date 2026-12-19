/**
 * A night sky full of fine stars, drawn once on a canvas (and again only when the canvas changes size: the
 * scenes are as tall as the window with a phone's address bar hidden, so the bar sliding in and out while
 * scrolling doesn't redraw it). Used by Winter and by Strawberry at night. Many tiny stars and very few bright ones make the sky look far away.
 * `band` says where the faint band of more stars lies, like the Milky Way: 1 in its middle, 0 outside.
 */
export function paintStars(cv: HTMLCanvasElement, { reach, band }: { reach: number; band: (x: number, y: number) => number }) {
  let size = "";
  const draw = (force = false) => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth || window.innerWidth;
    const h = cv.clientHeight || window.innerHeight;
    if (!force && size === `${w}x${h}x${dpr}`) return;
    size = `${w}x${h}x${dpr}`;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const g = cv.getContext("2d");
    if (!g) return;
    g.scale(dpr, dpr);
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const count = Math.round((w * h) / 150);
    for (let i = 0; i < count; i++) {
      const u = rnd();
      const v = rnd() * reach;
      const x = u * w;
      const y = v * h;
      if (rnd() > 0.36 + 0.64 * band(u, v)) continue;
      const bright = Math.pow(rnd(), 48);
      const r = 0.2 + rnd() * 0.22 + bright * 0.5;
      const a = (0.14 + 0.62 * Math.pow(rnd(), 2) + bright * 0.4) * (1 - Math.pow(v / reach, 3) * 0.7);
      const c = rnd();
      const rgb = c > 0.8 ? "255,236,214" : c > 0.45 ? "205,224,255" : "240,246,255";
      if (bright > 0.62) {
        const halo = g.createRadialGradient(x, y, 0, x, y, r * 3.6);
        halo.addColorStop(0, `rgba(${rgb},${a * 0.34})`);
        halo.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = halo;
        g.beginPath();
        g.arc(x, y, r * 3.6, 0, 7);
        g.fill();
      }
      g.fillStyle = `rgba(${rgb},${a})`;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }
  };
  draw();
  let t = 0;
  const later = () => {
    window.clearTimeout(t);
    t = window.setTimeout(() => draw(), 150);
  };
  const ro = new ResizeObserver(later);
  ro.observe(cv);
  // A browser may throw a canvas's picture away when memory runs low (phones, after switching apps).
  const again = () => draw(true);
  cv.addEventListener("contextrestored", again);
  return () => {
    ro.disconnect();
    cv.removeEventListener("contextrestored", again);
    window.clearTimeout(t);
  };
}
