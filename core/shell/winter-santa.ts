/**
 * Santa's sleigh for the Winter design (owner request 16 Dec 2026: "occasionally santa claus flies by and
 * disappears ... from left to right"). Our own drawing, made of curves, so it is sharp on every screen: a
 * sleigh with a sack of presents, Santa waving, three pairs of reindeer at a gallop and the one with the
 * red nose in front. `drawTeam` draws one moment of it; winter.tsx moves it across the sky.
 *
 * Units: a reindeer is about 100 wide; the sleigh stands at (0, 0), the lead reindeer about 640 ahead.
 */
type Ctx = CanvasRenderingContext2D;
type Tones = { body: string; far: string; chest: string; rim: string; rimFar: string; strap: string; gold: string; eye: string };

/** How far the team reaches from the sleigh's middle: left, right, up, down. */
export const TEAM = { left: 110, right: 690, up: 170, down: 75 };

// Path2D exists only in the browser, so the shapes are made the first time they are drawn.
const SHAPES = {
  DEER: "M-47 -9 C-50 -13 -52 -18 -49 -20 C-46 -20 -44 -16 -42 -13 C-34 -17 -20 -15 -6 -14 C6 -13 14 -17 20 -22 C26 -28 30 -37 34 -44 C36 -49 40 -52 45 -52 C50 -52 53 -49 57 -46 C62 -43 67 -41 70 -38 C72 -36 72 -33 69 -32 C65 -31 61 -31 57 -31 C54 -30 52 -28 50 -25 C48 -18 44 -10 39 -3 C37 2 33 8 26 10 C18 12 10 10 2 11 C-8 12 -16 9 -22 6 C-26 12 -34 13 -40 9 C-47 5 -49 -2 -47 -9 Z",
  CHEST: "M47 -27 C49 -20 47 -10 42 -2 C40 4 36 8 31 9 C34 3 35 -3 36 -9 C39 -16 43 -22 47 -27 Z",
  EAR: "M40 -50 C35 -54 29 -55 25 -53 C28 -49 34 -46 40 -46 Z",
  ANTLER: "M43 -51 C40 -60 33 -66 30 -75 C28 -82 31 -89 37 -94 C35 -88 34 -82 35 -77 C38 -80 42 -85 47 -87 C45 -82 41 -76 37 -72 C39 -68 41 -65 43 -62 C46 -67 51 -70 57 -71 C54 -67 49 -63 46 -58 C46 -55 46 -53 47 -51 Z M31 -74 C25 -77 20 -83 19 -90 C23 -85 28 -81 32 -79 Z M34 -66 C28 -67 22 -71 19 -76 C24 -73 30 -71 35 -70 Z",
  HARNESS: "M24 -27 C30 -18 33 -6 30 10 M-4 -14 C-2 -5 -3 4 -5 11.5 M27 -10 C14 -5 0 -3 -40 -3",
  BODY: "M-74 -34 C-80 -20 -78 -2 -66 8 C-58 14 -44 15 -28 15 L34 15 C48 15 58 8 61 -4 C63 -14 70 -22 80 -20 C87 -18 88 -10 83 -8 C80 -7 78 -10 79 -12 C73 -14 69 -8 68 -2 C65 14 52 25 34 25 L-40 25 C-66 25 -84 10 -87 -10 C-89 -24 -84 -36 -78 -41 C-74 -44 -70 -40 -74 -34 Z",
  SIDE: "M-77 -38 C-82 -20 -80 -2 -66 8 C-58 14 -44 16 -28 16 L34 16 C48 16 58 8 61 -3 C50 -2 42 -8 30 -9 C10 -11 -8 -6 -24 -12 C-44 -19 -58 -30 -77 -38 Z",
  TRIM: "M-77 -38 C-58 -30 -44 -19 -24 -12 C-8 -6 10 -11 30 -9 C42 -8 50 -2 61 -3",
  SWIRL: "M-58 -8 C-50 -16 -38 -12 -38 -4 C-38 3 -47 4 -48 -2 M-38 -4 C-30 8 -8 8 2 0 C8 -5 16 -4 17 1 C18 6 11 8 9 4 M17 1 C26 8 40 6 46 2",
  RUNNER: "M-84 41 C-92 41 -95 36 -92 33 M-84 41 L56 41 C80 41 96 32 98 16 C99 6 91 2 86 7 C83 11 87 15 90 13 M-52 25 L-56 41 M-10 25 L-10 41 M32 25 L38 41",
  SACK: "M-74 -30 C-84 -50 -78 -74 -58 -80 C-54 -86 -46 -88 -42 -84 C-24 -84 -14 -66 -16 -44 C-16 -32 -18 -22 -22 -14 C-44 -20 -60 -28 -74 -30 Z",
  SANTA: "M-12 -8 C-14 -24 -10 -40 2 -46 C12 -50 22 -46 26 -36 C30 -26 30 -14 28 -6 C14 -8 0 -6 -12 -8 Z",
} as const;
const made: Partial<Record<keyof typeof SHAPES, Path2D>> = {};
const shape = (k: keyof typeof SHAPES) => (made[k] ??= new Path2D(SHAPES[k]));

/** One leg: two tapered parts, a knee and a hoof; angles from straight down. */
function limb(c: Ctx, x: number, y: number, a1: number, l1: number, a2: number, l2: number, w0: number, w1: number, w2: number) {
  const kx = x + Math.sin(a1) * l1, ky = y + Math.cos(a1) * l1, fx = kx + Math.sin(a2) * l2, fy = ky + Math.cos(a2) * l2;
  const seg = (ax: number, ay: number, bx: number, by: number, wa: number, wb: number) => { const d = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / d, ny = (bx - ax) / d; c.moveTo(ax + nx * wa, ay + ny * wa); c.lineTo(bx + nx * wb, by + ny * wb); c.lineTo(bx - nx * wb, by - ny * wb); c.lineTo(ax - nx * wa, ay - ny * wa); c.closePath(); };
  c.beginPath(); seg(x, y, kx, ky, w0, w1); seg(kx, ky, fx, fy, w1, w2); c.fill();
  c.beginPath(); c.arc(kx, ky, w1, 0, 7); c.fill();
  const h = a2 + .55; // hoof
  c.beginPath(); c.moveTo(fx - Math.cos(a2) * w2 * 1.1, fy + Math.sin(a2) * w2); c.lineTo(fx + Math.cos(a2) * w2 * 1.1, fy - Math.sin(a2) * w2); c.lineTo(fx + Math.sin(h) * 6 + 1.6, fy + Math.cos(h) * 6); c.lineTo(fx + Math.sin(h) * 5 - 2.6, fy + Math.cos(h) * 5 + .6); c.closePath(); c.fill();
}
function deer(c: Ctx, ph: number, o: Tones) {
  // a flying gallop: front and hind pairs reach and fold in turn
  const s = Math.sin(ph), q = Math.sin(ph - .75), s2 = Math.sin(ph + .55), q2 = Math.sin(ph - .2);
  const nod = Math.sin(ph + .6) * .035;
  const all = (far: boolean) => { const k = far ? 1 : 0;
    const a = k ? s2 : s, b = k ? q2 : q;
    limb(c, 27 - k * 4, 3, .62 + a * .62, 20, .62 + a * .62 - .55 + b * .62, 20, 6, 2.9, 1.8);
    limb(c, -36 + k * 5, 0, -.42 - a * .60, 20, -.42 - a * .60 - .38 + b * .50, 23, 8.5, 3.2, 1.9); };
  const draw = (body: string, farC: string) => {
    c.fillStyle = farC; all(true);
    c.fillStyle = body; all(false); c.fill(shape("DEER"));
    c.save(); c.translate(24, -18); c.rotate(nod); c.translate(-24, 18); c.fill(shape("ANTLER")); c.fill(shape("EAR")); c.restore();
  };
  // rim light from the sky, then the body over it
  c.save(); c.translate(-.5, -1.5); draw(o.rim, o.rimFar); c.restore();
  draw(o.body, o.far);
  c.fillStyle = o.chest; c.fill(shape("CHEST"));
  c.strokeStyle = o.strap; c.lineWidth = 2; c.stroke(shape("HARNESS"));
  c.fillStyle = o.gold; for (const [x, y] of [[33.2, -8], [32.4, 0], [30.4, 7]]) { c.beginPath(); c.arc(x, y, 1.7, 0, 7); c.fill(); }
  c.fillStyle = o.eye; c.beginPath(); c.arc(52.5, -43.5, 1.1, 0, 7); c.fill();
}
/** Returns where the hand with the reins is. */
function sleigh(c: Ctx, t: number, o: Tones): [number, number] {
  const wave = Math.sin(t * 5.2) * .22;
  // sack and gifts
  c.fillStyle = o.rim; c.save(); c.translate(-.6, -1.6); c.fill(shape("SACK")); c.restore();
  let g = c.createLinearGradient(-80, -84, -20, -20); g.addColorStop(0, "#6b4a34"); g.addColorStop(.55, "#46301f"); g.addColorStop(1, "#24170f"); c.fillStyle = g; c.fill(shape("SACK"));
  const gift = (x: number, y: number, w: number, h: number, a: number, f: string, r: string) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = o.rim; c.fillRect(-w / 2 - .6, -h - 1.2, w, h); c.fillStyle = f; c.fillRect(-w / 2, -h, w, h); c.fillStyle = r; c.fillRect(-w * .1, -h, w * .2, h); c.fillRect(-w / 2, -h * .58, w, h * .17); c.beginPath(); c.ellipse(-3.4, -h - 2, 3.8, 2, .5, 0, 7); c.ellipse(3.4, -h - 2, 3.8, 2, -.5, 0, 7); c.fill(); c.restore(); };
  gift(-64, -71, 17, 15, -.32, "#8c1f2b", "#e9c878"); gift(-30, -76, 15, 18, .24, "#1f5a56", "#e7eef2"); gift(-47, -80, 16, 13, -.04, "#d9e3ea", "#a02734");
  g = c.createLinearGradient(-80, -84, -20, -20); g.addColorStop(0, "#75523a"); g.addColorStop(.5, "#4d3523"); g.addColorStop(1, "#24170f"); c.save(); c.beginPath(); c.rect(-100, -69, 100, 80); c.clip(); c.fillStyle = g; c.fill(shape("SACK")); c.restore();
  c.strokeStyle = "#caa565"; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-81, -66); c.quadraticCurveTo(-48, -60, -17, -66); c.stroke();
  // Santa: far arm holds the reins, near arm waves
  c.fillStyle = o.rim; c.save(); c.translate(-.6, -1.6); c.fill(shape("SANTA")); c.restore();
  g = c.createLinearGradient(-12, -46, 30, -8); g.addColorStop(0, "#c32a37"); g.addColorStop(1, "#6d0f1b"); c.fillStyle = g; c.fill(shape("SANTA"));
  c.fillStyle = "#2b1a14"; c.fillRect(-12, -16.5, 40, 5); c.fillStyle = "#e9c878"; c.fillRect(11, -17.6, 8, 7.2); c.fillStyle = "#2b1a14"; c.fillRect(13, -15.6, 4, 3.2);
  const arm = (x: number, y: number, a: number, b: number, l1: number, l2: number, f: string): [number, number] => { const kx = x + Math.cos(a) * l1, ky = y + Math.sin(a) * l1, hx = kx + Math.cos(b) * l2, hy = ky + Math.sin(b) * l2; c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = f; c.lineWidth = 10.5; c.beginPath(); c.moveTo(x, y); c.lineTo(kx, ky); c.lineTo(hx, hy); c.stroke(); c.strokeStyle = "#eef3f6"; c.lineWidth = 11.5; c.lineCap = "butt"; c.beginPath(); c.moveTo(hx - Math.cos(b) * 2.6, hy - Math.sin(b) * 2.6); c.lineTo(hx + Math.cos(b) * 1.8, hy + Math.sin(b) * 1.8); c.stroke(); c.fillStyle = "#1d1412"; c.beginPath(); c.arc(hx + Math.cos(b) * 6, hy + Math.sin(b) * 6, 5, 0, 7); c.fill(); return [hx + Math.cos(b) * 7, hy + Math.sin(b) * 7]; };
  const rein = arm(20, -32, .35, .05, 14, 13, "#8d1825");
  // head, beard, hat
  c.fillStyle = o.rim; c.beginPath(); c.arc(15.4, -57.6, 11.4, 0, 7); c.fill();
  c.fillStyle = "#d99c7c"; c.beginPath(); c.arc(17, -56, 10, 0, 7); c.fill();
  c.fillStyle = "#c97f63"; c.beginPath(); c.arc(27.2, -55.4, 2.5, 0, 7); c.fill();
  c.fillStyle = "#eef3f6"; c.beginPath(); c.moveTo(8, -58); c.bezierCurveTo(6, -44, 10, -33, 20, -29); c.bezierCurveTo(29, -33, 33, -43, 28, -51); c.bezierCurveTo(23, -50, 18, -51, 14, -56); c.closePath(); c.fill();
  c.fillStyle = "#c6d3dc"; c.beginPath(); c.moveTo(9, -52); c.bezierCurveTo(8, -42, 12, -34, 20, -29); c.bezierCurveTo(15, -37, 12, -44, 13, -54); c.closePath(); c.fill();
  c.fillStyle = "#241814"; c.beginPath(); c.arc(23.2, -58.6, 1.1, 0, 7); c.fill();
  const flap = Math.sin(t * 6.1) * 2.2;
  const hat = new Path2D(`M6 -61 C6 -74 16 -80 24 -75 C29 -71 30 -66 28.5 -61.5 Z M8 -68 C2 -80 -10 -82 -22 ${-74 + flap} C-12 ${-74 + flap * .6} -4 -70 6 -61 Z`);
  c.fillStyle = o.rim; c.save(); c.translate(-.4, -1.5); c.fill(hat); c.restore(); c.fillStyle = "#b32231"; c.fill(hat);
  c.strokeStyle = "#f4f8fa"; c.lineWidth = 5.4; c.lineCap = "round"; c.beginPath(); c.moveTo(6.4, -60); c.quadraticCurveTo(18, -66, 28.6, -61.4); c.stroke();
  c.fillStyle = "#f4f8fa"; c.beginPath(); c.arc(-23.5, -73 + flap, 4.6, 0, 7); c.fill();
  arm(0, -36, -2.15 - wave * .3, -1.62 + wave, 13, 13, "#b32231");
  // the sleigh itself
  c.strokeStyle = o.rim; c.lineWidth = 4.2; c.lineCap = "round"; c.save(); c.translate(-.2, -1); c.stroke(shape("RUNNER")); c.restore();
  g = c.createLinearGradient(0, 5, 0, 42); g.addColorStop(0, "#f0d491"); g.addColorStop(1, "#8d6530"); c.strokeStyle = g; c.lineWidth = 3.4; c.stroke(shape("RUNNER"));
  c.fillStyle = o.rim; c.save(); c.translate(-.8, -1.6); c.fill(shape("BODY")); c.fill(shape("SIDE")); c.restore();
  g = c.createLinearGradient(0, -40, 0, 26); g.addColorStop(0, "#a71d2c"); g.addColorStop(.6, "#6e0f1c"); g.addColorStop(1, "#3c0810"); c.fillStyle = g; c.fill(shape("BODY")); c.fill(shape("SIDE"));
  g = c.createLinearGradient(-80, 0, 70, 0); g.addColorStop(0, "#f3dca0"); g.addColorStop(.5, "#c99a4e"); g.addColorStop(1, "#f0d491"); c.strokeStyle = g; c.lineWidth = 3.2; c.stroke(shape("TRIM")); c.lineWidth = 1.7; c.stroke(shape("SWIRL"));
  return rein;
}
const TONES: Tones = { body: "#33251d", far: "#1d1511", chest: "#9c8a78", rim: "#8fd9dc", rimFar: "#4e8a90", strap: "#a3202e", gold: "#f3d58c", eye: "#0c0806" };
const TONES_FAR: Tones = { ...TONES, body: "#241a15", far: "#17110d", chest: "#75685b", rim: "#69aab0", rimFar: "#3b6a70" };
const ROW = [
  { x: 205, i: 1, lead: false },
  { x: 330, i: 2, lead: false },
  { x: 455, i: 3, lead: false },
  { x: 575, i: 4, lead: true },
];
/** Each part rises and sinks a little after the one in front of it. */
const bobAt = (t: number, i: number) => Math.sin(t * 2.1 - i * 0.7) * 5 - i * 7;

/** Draws the whole team with the sleigh at (0,0); all in front of it to the right. */
export function drawTeam(c: Ctx, t: number) {
  const bob = (i: number) => bobAt(t, i);
  c.save(); c.translate(0, bob(0)); const rein = sleigh(c, t, TONES); c.restore();
  const ry = rein[1] + bob(0), rx = rein[0];
  // reins and traces, behind the near reindeer
  const line = (dx: number, dy: number, w: number, col: string) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(rx, ry); let px = rx, py = ry; for (const { x, i } of ROW) { const X = x + 30 + dx, Y = bob(i) - 24 + dy; c.quadraticCurveTo((px + X) / 2, (py + Y) / 2 + 9, X, Y); px = X; py = Y; } c.stroke(); };
  line(14, -13, 1.3, "rgba(190,120,90,.5)");
  for (const { x, i, lead } of ROW) if (!lead) { c.save(); c.translate(x + 17, bob(i) - 12); deer(c, t * 7.4 - i * .9 + 1.1, TONES_FAR); c.restore(); }
  c.strokeStyle = "rgba(160,40,50,.9)"; c.lineWidth = 1.8; c.beginPath(); c.moveTo(82, bob(0) + 12); let px = 82, py = bob(0) + 12; for (const { x, i } of ROW) { const X = x - 40, Y = bob(i) - 3; c.quadraticCurveTo((px + X) / 2, (py + Y) / 2 + 5, X, Y); px = x + 28; py = bob(i) - 8; c.moveTo(px, py); } c.stroke();
  for (const { x, i } of ROW) { c.save(); c.translate(x, bob(i)); deer(c, t * 7.4 - i * .9, TONES); c.restore(); }
  line(0, 0, 1.5, "rgba(214,150,110,.8)");
}

/** The lights, drawn over the darkened team: the lantern on the sleigh and the red nose. */
export function drawLights(c: Ctx, t: number) {
  const glow = (x: number, y: number, r: number, rgb: string, strength: number, core: string, size: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${strength})`);
    g.addColorStop(0.22, `rgba(${rgb},${strength * 0.36})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
    c.fillStyle = core;
    c.beginPath();
    c.arc(x, y, size, 0, 7);
    c.fill();
  };
  glow(79, -2 + bobAt(t, 0), 52 + Math.sin(t * 9) * 2, "255,198,104", 0.8, "#fff0c2", 3);
  glow(575 + 70.6, -36 + bobAt(t, 4), 28, "255,62,46", 0.9, "#ff7a63", 3.1);
}
