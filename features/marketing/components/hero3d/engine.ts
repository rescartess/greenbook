import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { JOURNEY_END, PATH_STOPS } from "./path";

/**
 * The home page's 3D world (owner request 28 Nov 2026: "3D moving, premium, cold, mysterious"; 29 Nov 2026:
 * "you move inside, outside or sideways as if you are moving in a 3D place ... completely rebuild it into 3D").
 * At the start, answer keys (A, B, C, D, ✓ and blanks) fly in and lock into a sphere around a chrome Q, our
 * logo; the pointer pushes keys out and a press sinks one and sends a ripple. Scrolling flies the camera into
 * the sphere (the keys burst around you), out the other side and on through space, swinging left and right
 * past drifting answer keys and dust, through chrome rings, to a big chrome Q at the end. Plain three.js,
 * loaded only on the home page.
 */

export type HeroColors = { accent: string; ink: string; bg: string };
export type HeroOptions = { reducedMotion: boolean; small: boolean; font: string };
export type HeroEngine = {
  /** Where the sphere should sit at the start, in pixels inside the canvas box (its centre and diameter). */
  place(cx: number, cy: number, size: number): void;
  resize(width: number, height: number): void;
  pointer(x: number | null, y?: number): boolean;
  press(x: number, y: number): boolean;
  /** How far along the journey the page is, in stations (0 = the start). */
  travel(u: number): void;
  colors(c: HeroColors): void;
  /** While on, the page's own animation loop (Journey.tsx) calls render() once per frame. */
  running(on: boolean): void;
  render(): void;
  /** Prepares every shader before the first scroll, so flying in never stalls. */
  warm(): Promise<void>;
  /** For the #3d-check panel: frames per second and the drawing resolution. */
  stats(): { fps: number; dpr: number };
  dispose(): void;
};

export { JOURNEY_END, PATH_STOPS } from "./path";

const GLYPHS = ["", "A", "B", "C", "D", "✓"] as const;
const RADIUS = 3;
const KEY = 0.56;
/** The whole object's size in world units (sphere + orbits), used to fit it into its slot. */
const SPAN = 9;

type Key = {
  normal: THREE.Vector3;
  target: THREE.Quaternion;
  from: THREE.Vector3;
  fromQ: THREE.Quaternion;
  delay: number;
  glyph: number;
  tone: 0 | 1 | 2; // dark, light, accent
  slot: number; // index inside its glyph mesh
  push: number;
  pushV: number;
  press: number;
  flash: number;
  spinAxis: THREE.Vector3;
  rand: number;
};

const ease = (t: number) => {
  // ease-out with a small overshoot, so keys land with a click
  const c1 = 1.25;
  const c3 = c1 + 1;
  const x = Math.min(1, Math.max(0, t));
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function glyphTexture(text: string, font: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, 128, 128);
  if (text) {
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `700 ${text === "✓" ? 78 : 72}px ${font}`;
    g.fillText(text, 64, 68);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Returns null when the device has no WebGL; the page then simply shows no sphere. */
export function createHeroEngine(host: HTMLElement, opts: HeroOptions): HeroEngine | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  // Sharp enough on Retina, light enough for 60 frames a second; lowered further while frames run long.
  const maxDpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const minDpr = Math.min(maxDpr, 0.9);
  let dpr = maxDpr;
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envTex: THREE.Texture | null = null;
  const makeEnv = () => {
    try {
      envTex?.dispose();
      envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
    } catch {
      scene.environment = null;
    }
  };
  makeEnv();
  scene.environmentIntensity = 0.55;
  // Safari may drop the GPU context of a page it parks; the reflections are rebuilt when it comes back.
  const onRestored = () => {
    makeEnv();
    draw();
  };
  renderer.domElement.addEventListener("webglcontextrestored", onRestored);

  // Far things fade into the page's dark (the fog takes the page's own background color).
  scene.fog = new THREE.Fog(0x0b101c, 24, 78);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 160);
  const CAM_Z = 16;
  camera.position.set(0, 0, CAM_Z);

  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(4, 7, 9);
  const rim = new THREE.DirectionalLight(0xffffff, 3);
  rim.position.set(-7, -3, -6);
  scene.add(key, rim, new THREE.AmbientLight(0xffffff, 0.08));

  // Everything that moves together: the sphere, the Q and the orbits.
  const world = new THREE.Group();
  const tilt = new THREE.Group();
  const spin = new THREE.Group();
  scene.add(world);
  world.add(tilt);
  tilt.add(spin);

  // ---- Chrome Q (the logo's ring and tail) ----
  const chrome = new THREE.MeshPhysicalMaterial({ color: 0xdfe4ec, metalness: 1, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.08 });
  const q = new THREE.Group();
  const ringGeo = new THREE.TorusGeometry(1.05, 0.27, 48, 128);
  const tailGeo = new THREE.CapsuleGeometry(0.22, 0.95, 12, 24);
  q.add(new THREE.Mesh(ringGeo, chrome));
  const tail = new THREE.Mesh(tailGeo, chrome);
  tail.position.set(0.98, -0.98, 0);
  tail.rotation.z = Math.PI / 4;
  q.add(tail);
  tilt.add(q);

  // The particle that orbits the Q, with a light that glints on the chrome.
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const particle = new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 24), glowMat);
  const particleLight = new THREE.PointLight(0xffffff, 9, 7, 1.6);
  particle.add(particleLight);
  tilt.add(particle);

  // ---- Orbits ----
  const orbitMat = new THREE.MeshStandardMaterial({ color: 0xc9d1de, metalness: 1, roughness: 0.25, transparent: true, opacity: 0.75 });
  const orbitGeo = new THREE.TorusGeometry(4.25, 0.011, 6, 320);
  const beadGeo = new THREE.SphereGeometry(0.065, 16, 16);
  const orbits = [
    { rot: new THREE.Euler(1.2, 0.35, 0.2), speed: 0.32, phase: 0 },
    { rot: new THREE.Euler(1.75, -0.55, -0.4), speed: -0.22, phase: 2.1 },
  ].map((o) => {
    const g = new THREE.Group();
    g.rotation.copy(o.rot);
    g.add(new THREE.Mesh(orbitGeo, orbitMat));
    const bead = new THREE.Mesh(beadGeo, glowMat);
    g.add(bead);
    tilt.add(g);
    return { ...o, bead };
  });

  // ---- Keys ----
  const n = opts.small ? 72 : 104;
  const bodyGeo = new RoundedBoxGeometry(KEY, KEY, 0.3, opts.small ? 2 : 3, 0.1);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.15, roughness: 0.3, envMapIntensity: 1.25 });
  const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, n);
  bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  spin.add(bodies);

  const rng = (() => {
    let s = 20261128;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  })();
  const keys: Key[] = [];
  const counts = new Array(GLYPHS.length).fill(0);
  const golden = Math.PI * (3 - Math.sqrt(5));
  const z = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = golden * i;
    const normal = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r).normalize();
    const target = new THREE.Quaternion().setFromUnitVectors(z, normal);
    // a little twist per key, so the sphere isn't a perfect grid
    target.multiply(new THREE.Quaternion().setFromAxisAngle(z, (rng() - 0.5) * 0.5));
    const roll = rng();
    const glyph = roll < 0.4 ? 0 : roll < 0.92 ? 1 + Math.floor(rng() * 4) : 5;
    const t = rng();
    const tone: Key["tone"] = t < 0.64 ? 0 : t < 0.86 ? 1 : 2;
    const dir = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
    keys.push({
      normal,
      target,
      from: dir.multiplyScalar(8 + rng() * 9),
      fromQ: new THREE.Quaternion().setFromEuler(new THREE.Euler(rng() * 6, rng() * 6, rng() * 6)),
      delay: 0.35 + rng() * 1.1,
      glyph,
      tone,
      slot: counts[glyph]++,
      push: 0,
      pushV: 0,
      press: 0,
      flash: 0,
      spinAxis: new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(),
      rand: rng(),
    });
  }

  const glyphGeo = new THREE.PlaneGeometry(KEY * 0.62, KEY * 0.62);
  const textures = GLYPHS.map((g) => glyphTexture(g, opts.font));
  const glyphMeshes = GLYPHS.map((_, gi) => {
    if (gi === 0 || counts[gi] === 0) return null;
    const m = new THREE.InstancedMesh(
      glyphGeo,
      new THREE.MeshBasicMaterial({ map: textures[gi], transparent: true, depthWrite: false, toneMapped: false }),
      counts[gi],
    );
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    spin.add(m);
    return m;
  });

  // ---- The journey: a path for the camera, and what floats along it ----
  const small = opts.small;
  const FIELD = small ? 130 : 300;
  const DUST = small ? 700 : 1800;
  const pathPts: THREE.Vector3[] = [];
  const pathU: number[] = [];
  let curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, CAM_Z), new THREE.Vector3(0, 0, 0)]);
  /** Camera position at journey position u. */
  const camAt = (u: number, out = new THREE.Vector3()) => {
    const uu = Math.min(JOURNEY_END, Math.max(0, u));
    let k = 0;
    while (k < pathU.length - 2 && uu > pathU[k + 1]) k++;
    const local = (uu - pathU[k]) / Math.max(1e-6, pathU[k + 1] - pathU[k]);
    return curve.getPoint(Math.min(1, (k + Math.min(1, Math.max(0, local))) / (pathPts.length - 1)), out);
  };

  // Drifting answer keys along the way (their own instanced meshes, same look as the sphere's keys).
  const fieldBodies = new THREE.InstancedMesh(bodyGeo, bodyMat, FIELD);
  scene.add(fieldBodies);
  type Floater = { u: number; off: THREE.Vector3; q: THREE.Quaternion; axis: THREE.Vector3; speed: number; scale: number; glyph: number; slot: number; tone: number };
  const floaters: Floater[] = [];
  const fieldCounts = new Array(GLYPHS.length).fill(0);
  for (let i = 0; i < FIELD; i++) {
    const roll = rng();
    const glyph = roll < 0.35 ? 0 : roll < 0.9 ? 1 + Math.floor(rng() * 4) : 5;
    const ang = rng() * Math.PI * 2;
    const rad = 2.6 + Math.pow(rng(), 0.8) * 10;
    const t = rng();
    floaters.push({
      u: 0.9 + rng() * (JOURNEY_END + 0.4 - 0.9),
      off: new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.75, (rng() - 0.5) * 6),
      q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rng() * 6, rng() * 6, rng() * 6)),
      axis: new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(),
      speed: (0.15 + rng() * 0.5) * (rng() < 0.5 ? -1 : 1),
      scale: 0.7 + rng() * 1.1,
      glyph,
      slot: fieldCounts[glyph]++,
      tone: t < 0.62 ? 0 : t < 0.86 ? 1 : 2,
    });
  }
  const fieldGlyphs = GLYPHS.map((_, gi) => {
    if (gi === 0 || fieldCounts[gi] === 0) return null;
    const m = new THREE.InstancedMesh(glyphGeo, new THREE.MeshBasicMaterial({ map: textures[gi], transparent: true, depthWrite: false, toneMapped: false, fog: true }), fieldCounts[gi]);
    scene.add(m);
    return m;
  });
  const fieldBase = floaters.map(() => new THREE.Vector3());

  // Dust: tiny lights in a long tube around the path, for depth.
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(DUST * 3);
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ size: small ? 0.07 : 0.055, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);
  const dustSeed = Array.from({ length: DUST }, () => [rng() * (JOURNEY_END + 1.2) - 0.4, rng() * Math.PI * 2, 1.2 + rng() * 16, (rng() - 0.5) * 8]);

  // Chrome rings the camera flies through, one between each pair of stops.
  const gateGeo = new THREE.TorusGeometry(3.3, 0.045, 10, 160);
  const gateMat = new THREE.MeshStandardMaterial({ color: 0xd7dde7, metalness: 1, roughness: 0.2 });
  const gateU = [0.95, 2.1, 3.9, 5.4, 6.55];
  const gates = gateU.map((u, i) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(gateGeo, gateMat));
    const bead = new THREE.Mesh(beadGeo, glowMat);
    bead.scale.setScalar(1.6);
    g.add(bead);
    scene.add(g);
    return { g, u, bead, phase: i * 1.7 };
  });

  // At the end: the Q again, big, with its orbits.
  const endQ = new THREE.Group();
  const endRing = new THREE.Mesh(ringGeo, chrome);
  const endTail = new THREE.Mesh(tailGeo, chrome);
  endTail.position.copy(tail.position);
  endTail.rotation.copy(tail.rotation);
  endQ.add(endRing, endTail);
  const endOrbits = [new THREE.Euler(1.3, 0.4, 0.1), new THREE.Euler(1.8, -0.5, -0.5)].map((rot) => {
    const g = new THREE.Group();
    g.rotation.copy(rot);
    g.add(new THREE.Mesh(orbitGeo, orbitMat));
    g.scale.setScalar(0.62);
    endQ.add(g);
    return g;
  });
  endQ.scale.setScalar(2.1);
  scene.add(endQ);

  const lookAt = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  const buildPath = () => {
    const c = world.position;
    const sc = world.scale.x;
    pathPts.length = 0;
    pathU.length = 0;
    const push = (u: number, x: number, y: number, z: number) => {
      pathU.push(u);
      pathPts.push(new THREE.Vector3(x, y, z));
    };
    push(0, 0, 0, CAM_Z);
    push(0.38, c.x * 0.75, c.y * 0.75, c.z + 6 * sc);
    push(0.72, c.x, c.y, c.z); // through the middle of the sphere
    let z = c.z - 10;
    PATH_STOPS.forEach((st, i) => {
      z -= i === 0 ? 4 : 17;
      push(st.u, st.side * 3.2, i % 2 ? 0.7 : -0.5, z);
    });
    push(JOURNEY_END + 0.6, PATH_STOPS[PATH_STOPS.length - 1].side * 2.4, 0.2, z - 8);
    curve = new THREE.CatmullRomCurve3(pathPts, false, "catmullrom", 0.35);
    floaters.forEach((f, i) => fieldBase[i].copy(camAt(f.u, tmpV)).add(f.off));
    dustSeed.forEach(([u, ang, rad, dz], i) => {
      camAt(u, tmpV);
      dustPos[i * 3] = tmpV.x + Math.cos(ang) * rad;
      dustPos[i * 3 + 1] = tmpV.y + Math.sin(ang) * rad * 0.7;
      dustPos[i * 3 + 2] = tmpV.z + dz;
    });
    dustGeo.attributes.position.needsUpdate = true;
    dustGeo.computeBoundingSphere();
    gates.forEach((gt) => {
      camAt(gt.u, tmpV);
      gt.g.position.copy(tmpV);
      gt.g.lookAt(camAt(gt.u + 0.05, tmpV2));
    });
    camAt(JOURNEY_END, tmpV);
    endQ.position.set(tmpV.x + PATH_STOPS[PATH_STOPS.length - 1].side * 3.6, tmpV.y + 0.4, tmpV.z - 17);
  };

  // ---- Colors ----
  const tones = [new THREE.Color(0x15171c), new THREE.Color(0xe7eaef), new THREE.Color(0x4f6bff)];
  const glyphOn = [new THREE.Color(0xe7eaef), new THREE.Color(0x15171c), new THREE.Color(0xffffff)];
  const tmpC = new THREE.Color();
  const paint = (k: Key, i: number) => {
    const base = tones[k.tone];
    tmpC.copy(base).lerp(tones[2], k.flash);
    bodies.setColorAt(i, tmpC);
    const gm = glyphMeshes[k.glyph];
    if (gm) {
      tmpC.copy(glyphOn[k.tone]).lerp(glyphOn[2], k.flash);
      gm.setColorAt(k.slot, tmpC);
    }
  };
  const applyColors = () => {
    keys.forEach(paint);
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    glyphMeshes.forEach((m) => m?.instanceColor && (m.instanceColor.needsUpdate = true));
    floaters.forEach((f, i) => {
      fieldBodies.setColorAt(i, tones[f.tone]);
      fieldGlyphs[f.glyph]?.setColorAt(f.slot, glyphOn[f.tone]);
    });
    if (fieldBodies.instanceColor) fieldBodies.instanceColor.needsUpdate = true;
    fieldGlyphs.forEach((m) => m?.instanceColor && (m.instanceColor.needsUpdate = true));
  };

  // ---- State ----
  let width = 1;
  let height = 1;
  let u = 0;
  /** The sphere's part of the journey: 0 at the start, 1 once the camera is through it. */
  let scrollP = 0;
  let pointerLocal: THREE.Vector3 | null = null;
  let tiltX = 0;
  let tiltY = 0;
  let tiltTX = 0;
  let tiltTY = 0;
  let spinY = 0.6;
  // The camera leans with the pointer at the start, so the sphere, the dust and the name move against each
  // other: depth you notice before you scroll.
  let parX = 0;
  let parY = 0;
  let camX = 0;
  let camY = 0;
  let fpsAvg = 16.7;
  const ripples: { normal: THREE.Vector3; t0: number }[] = [];
  // seconds since the last frame (three.js's Clock is deprecated)
  let last = performance.now();
  const clock = {
    getDelta() {
      const now = performance.now();
      const d = (now - last) / 1000;
      last = now;
      return d;
    },
  };
  let elapsed = opts.reducedMotion ? 10 : 0;
  let on = false;
  let frames = 0;

  const ray = new THREE.Raycaster();
  const sphere = new THREE.Sphere(new THREE.Vector3(), RADIUS + 0.2);
  const inv = new THREE.Matrix4();
  const ndc = new THREE.Vector2();
  const hitAt = (x: number, y: number) => {
    ndc.set((x / width) * 2 - 1, -(y / height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    spin.updateWorldMatrix(true, false);
    inv.copy(spin.matrixWorld).invert();
    const local = ray.ray.clone().applyMatrix4(inv);
    const hit = local.intersectSphere(sphere, new THREE.Vector3());
    return hit ? hit.normalize() : null;
  };

  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const lift = new THREE.Matrix4().makeTranslation(0, 0, 0.152);
  const spinQ = new THREE.Quaternion();
  const AHEAD = new THREE.Vector3(0, 0, -10);

  const draw = () => {
    const raw = clock.getDelta();
    const dt = Math.min(raw, 1 / 20);
    elapsed += dt;
    const motion = opts.reducedMotion ? 0 : 1;

    // Keep it smooth: while frames keep running long, draw at a lower resolution, one step at a time.
    if (on) {
      frames++;
      fpsAvg += (Math.min(raw, 0.1) * 1000 - fpsAvg) * 0.05;
      if (frames > 90 && fpsAvg > 21 && dpr > minDpr) {
        dpr = Math.max(minDpr, dpr - 0.2);
        renderer.setPixelRatio(dpr);
        renderer.setSize(width, height, false);
        frames = 0;
        fpsAvg = 16.7;
      }
    }

    spinY += dt * 0.14 * motion;
    tiltX += (tiltTX - tiltX) * Math.min(1, dt * 3);
    tiltY += (tiltTY - tiltY) * Math.min(1, dt * 3);
    tilt.rotation.set(0.18 + tiltX, tiltY, 0);
    spin.rotation.y = spinY;
    q.rotation.set(Math.sin(elapsed * 0.4) * 0.22 * motion, Math.sin(elapsed * 0.3) * 0.8 * motion, 0);

    const a = elapsed * 1.1 * motion + 0.8;
    particle.position.set(Math.cos(a) * 1.9, Math.sin(a * 0.7) * 0.5, Math.sin(a) * 1.9);
    orbits.forEach((o) => {
      const t = elapsed * o.speed * motion + o.phase;
      o.bead.position.set(Math.cos(t) * 4.25, Math.sin(t) * 4.25, 0);
    });

    const explode = smooth(0.12, 0.8, scrollP);
    // The camera: on its path, looking straight ahead at the start, then a little ahead along the path.
    camAt(u, camera.position);
    camAt(u + 0.35, lookAt);
    lookAt.z -= 4;
    tmpV.copy(camera.position).add(AHEAD);
    lookAt.lerp(tmpV, 1 - smooth(0.02, 0.4, u));
    // a slow sway, so standing still is never quite still
    lookAt.x += Math.sin(elapsed * 0.25) * 0.25 * motion * smooth(0.5, 1.2, u);
    lookAt.y += Math.cos(elapsed * 0.2) * 0.18 * motion * smooth(0.5, 1.2, u);
    // At the start the camera leans with the pointer and drifts a little on its own (phones too).
    camX += (parX - camX) * Math.min(1, dt * 2.4);
    camY += (parY - camY) * Math.min(1, dt * 2.4);
    const lean = 1 - smooth(0.05, 0.7, u);
    camera.position.x += (camX * 1.1 + Math.sin(elapsed * 0.23) * 0.35 * motion) * lean;
    camera.position.y += (camY * 0.7 + Math.cos(elapsed * 0.19) * 0.22 * motion) * lean;
    camera.lookAt(lookAt);
    let recolor = false;

    // the sphere stays lit and turning only while it can be seen
    world.visible = u < 1.6;
    for (let i = 0; i < (world.visible ? n : 0); i++) {
      const k = keys[i];
      const t = opts.reducedMotion ? 1 : ease((elapsed - k.delay) / 1.5);

      // Pointer: keys near it rise out of the sphere (spring).
      let want = 0;
      if (pointerLocal) {
        const d = k.normal.dot(pointerLocal);
        want = Math.max(0, (d - 0.82) / 0.18) * 0.75;
      }
      for (const r of ripples) {
        const age = elapsed - r.t0;
        const ang = Math.acos(Math.min(1, Math.max(-1, k.normal.dot(r.normal))));
        const local = age - ang * 0.18;
        if (local > 0) want += Math.sin(local * 12) * 0.32 * Math.exp(-local * 3.2);
      }
      k.pushV += ((want - k.push) * 90 - k.pushV * 11) * dt;
      k.push += k.pushV * dt;
      if (k.press > 0) k.press = Math.max(0, k.press - dt * 1.6);
      if (k.flash > 0) {
        k.flash = Math.max(0, k.flash - dt * 0.7);
        recolor = true;
      }

      const out = RADIUS + k.push - smooth(0, 0.25, k.press) * 0.3 + explode * (2.5 + k.rand * 7);
      pos.copy(k.normal).multiplyScalar(out);
      quat.copy(k.target);
      if (explode > 0) quat.premultiply(spinQ.setFromAxisAngle(k.spinAxis, explode * (2 + k.rand * 4)));
      if (t < 1) {
        pos.lerpVectors(k.from, pos, t);
        quat.slerpQuaternions(k.fromQ, quat, Math.min(1, Math.max(0, t)));
      }
      m4.compose(pos, quat, one);
      bodies.setMatrixAt(i, m4);
      const gm = glyphMeshes[k.glyph];
      if (gm) gm.setMatrixAt(k.slot, m4.multiply(lift));
    }
    if (world.visible) {
      bodies.instanceMatrix.needsUpdate = true;
      glyphMeshes.forEach((m) => m && (m.instanceMatrix.needsUpdate = true));
    }
    if (recolor) applyColors();
    while (ripples.length && elapsed - ripples[0].t0 > 3) ripples.shift();

    // the far world only matters once the journey starts
    const far = u > 0.05;
    fieldBodies.visible = far;
    dust.visible = true;
    if (far) {
      floaters.forEach((f, i) => {
        quat.copy(f.q).premultiply(spinQ.setFromAxisAngle(f.axis, elapsed * f.speed * motion));
        pos.copy(fieldBase[i]);
        pos.y += Math.sin(elapsed * 0.4 + i) * 0.25 * motion;
        tmpV2.setScalar(f.scale);
        m4.compose(pos, quat, tmpV2);
        fieldBodies.setMatrixAt(i, m4);
        fieldGlyphs[f.glyph]?.setMatrixAt(f.slot, m4.multiply(lift));
      });
      fieldBodies.instanceMatrix.needsUpdate = true;
      fieldGlyphs.forEach((m) => m && (m.instanceMatrix.needsUpdate = true));
    }
    fieldGlyphs.forEach((m) => m && (m.visible = far));
    gates.forEach((gt) => {
      const a = elapsed * 0.35 * motion + gt.phase;
      gt.bead.position.set(Math.cos(a) * 3.3, Math.sin(a) * 3.3, 0);
      gt.g.rotateZ(dt * 0.05 * motion);
    });
    endQ.rotation.y = Math.sin(elapsed * 0.3) * 0.6 * motion;
    endQ.rotation.x = Math.sin(elapsed * 0.2) * 0.15 * motion;
    endOrbits.forEach((o, i) => (o.rotation.z += dt * (i ? -0.15 : 0.2) * motion));

    renderer.render(scene, camera);
  };

  buildPath();
  applyColors();

  const engine: HeroEngine = {
    resize(w, h) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (!on) draw();
    },
    place(cx, cy, size) {
      const viewH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * CAM_Z;
      const viewW = viewH * camera.aspect;
      world.position.set((cx / width - 0.5) * viewW, -(cy / height - 0.5) * viewH, 0);
      world.scale.setScalar(((size / height) * viewH) / SPAN);
      buildPath();
      if (!on) draw();
    },
    pointer(x, y) {
      if (x === null || y === undefined) {
        pointerLocal = null;
        tiltTX = tiltTY = 0;
        parX = parY = 0;
        if (!on) draw();
        return false;
      }
      tiltTY = ((x / width) * 2 - 1) * 0.35;
      tiltTX = ((y / height) * 2 - 1) * 0.22;
      parX = (x / width) * 2 - 1;
      parY = -((y / height) * 2 - 1);
      pointerLocal = scrollP < 0.3 ? hitAt(x, y) : null;
      if (!on) draw();
      return pointerLocal !== null;
    },
    press(x, y) {
      const hit = scrollP < 0.3 ? hitAt(x, y) : null;
      if (!hit) return false;
      let best = 0;
      let bestDot = -2;
      keys.forEach((k, i) => {
        const d = k.normal.dot(hit);
        if (d > bestDot) {
          bestDot = d;
          best = i;
        }
      });
      keys[best].press = 1;
      keys[best].flash = 1;
      keys[best].pushV -= 6;
      ripples.push({ normal: keys[best].normal.clone(), t0: elapsed });
      if (!on) draw();
      return true;
    },
    travel(next) {
      u = Math.max(0, next);
      scrollP = Math.min(1, u / 0.85);
      if (!on) draw();
    },
    colors({ accent, ink, bg }) {
      const a = new THREE.Color(accent);
      tones[2].copy(a);
      glyphOn[2].set(ink);
      particleLight.color.copy(a);
      glowMat.color.copy(a).lerp(new THREE.Color(0xffffff), 0.35);
      rim.color.copy(a);
      dustMat.color.copy(a).lerp(new THREE.Color(0xffffff), 0.5);
      if (bg) (scene.fog as THREE.Fog).color.set(bg);
      applyColors();
      if (!on) draw();
    },
    running(next) {
      if (next === on) return;
      on = next;
      if (on) {
        clock.getDelta();
        frames = 0;
        fpsAvg = 16.7;
      }
    },
    render() {
      if (on) draw();
    },
    async warm() {
      // Compile every material now (everything shown for a moment), not when it first flies into view.
      const shown = [world.visible, fieldBodies.visible, ...fieldGlyphs.map((m) => m?.visible ?? false)];
      world.visible = fieldBodies.visible = true;
      fieldGlyphs.forEach((m) => m && (m.visible = true));
      try {
        await renderer.compileAsync(scene, camera);
      } catch {
        // drawing still works; it just compiles on first use
      }
      world.visible = shown[0];
      fieldBodies.visible = shown[1];
      fieldGlyphs.forEach((m, i) => m && (m.visible = shown[i + 2]));
    },
    stats() {
      return { fps: Math.round(1000 / Math.max(1, fpsAvg)), dpr: Math.round(dpr * 100) / 100 };
    },
    dispose() {
      engine.running(false);
      renderer.domElement.removeEventListener("webglcontextrestored", onRestored);
      [ringGeo, tailGeo, orbitGeo, beadGeo, bodyGeo, glyphGeo, particle.geometry, dustGeo, gateGeo].forEach((g) => g.dispose());
      [chrome, glowMat, orbitMat, bodyMat, dustMat, gateMat].forEach((m) => m.dispose());
      fieldGlyphs.forEach((m) => {
        (m?.material as THREE.Material | undefined)?.dispose();
        m?.dispose();
      });
      fieldBodies.dispose();
      glyphMeshes.forEach((m) => (m?.material as THREE.Material | undefined)?.dispose());
      textures.forEach((t) => t.dispose());
      envTex?.dispose();
      pmrem.dispose();
      bodies.dispose();
      glyphMeshes.forEach((m) => m?.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
  return engine;
}
