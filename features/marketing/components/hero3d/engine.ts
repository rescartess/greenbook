import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * The home page's 3D hero (owner request 28 Nov 2026: "3D moving, premium, cold, mysterious", ideas from a
 * reference video). Answer keys (A, B, C, D, ✓ and blanks) fly in and lock into a sphere around a chrome Q,
 * our logo; two thin orbits carry a particle each, like the logo's. The pointer pushes keys out, a press
 * sinks one and sends a ripple, and scrolling away scatters them. Plain three.js, loaded only on the home page.
 */

export type HeroColors = { accent: string; ink: string };
export type HeroOptions = { reducedMotion: boolean; small: boolean; font: string };
export type HeroEngine = {
  /** Where the sphere should sit, in pixels inside the canvas box (its centre and diameter). */
  place(cx: number, cy: number, size: number): void;
  resize(width: number, height: number): void;
  pointer(x: number | null, y?: number): boolean;
  press(x: number, y: number): boolean;
  scroll(progress: number): void;
  colors(c: HeroColors): void;
  running(on: boolean): void;
  dispose(): void;
};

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
  const maxDpr = opts.small ? 1.5 : 1.75;
  let dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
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
  const orbitMat = new THREE.MeshPhysicalMaterial({ color: 0xc9d1de, metalness: 1, roughness: 0.25, transparent: true, opacity: 0.75 });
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
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.15, roughness: 0.34, clearcoat: 0.9, clearcoatRoughness: 0.22 });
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
  };

  // ---- State ----
  let width = 1;
  let height = 1;
  let scrollP = 0;
  let pointerLocal: THREE.Vector3 | null = null;
  let tiltX = 0;
  let tiltY = 0;
  let tiltTX = 0;
  let tiltTY = 0;
  let spinY = 0.6;
  const ripples: { normal: THREE.Vector3; t0: number }[] = [];
  const clock = new THREE.Clock();
  let elapsed = opts.reducedMotion ? 10 : 0;
  let raf = 0;
  let on = false;
  let slow = 0;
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

  const frame = () => {
    raf = on ? requestAnimationFrame(frame) : 0;
    const dt = Math.min(clock.getDelta(), 1 / 20);
    elapsed += dt;
    const motion = opts.reducedMotion ? 0 : 1;

    // Slow phones: drop the pixel ratio once if frames take too long.
    frames++;
    if (dt > 1 / 40) slow++;
    if (frames === 90 && slow > 45 && dpr > 1) {
      dpr = 1;
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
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

    const explode = smooth(0.04, 0.85, scrollP);
    camera.position.z = CAM_Z - scrollP * 3.5;
    let recolor = false;

    for (let i = 0; i < n; i++) {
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
    bodies.instanceMatrix.needsUpdate = true;
    glyphMeshes.forEach((m) => m && (m.instanceMatrix.needsUpdate = true));
    if (recolor) applyColors();
    while (ripples.length && elapsed - ripples[0].t0 > 3) ripples.shift();

    renderer.render(scene, camera);
  };

  applyColors();

  const engine: HeroEngine = {
    resize(w, h) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (!on) frame();
    },
    place(cx, cy, size) {
      const viewH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * CAM_Z;
      const viewW = viewH * camera.aspect;
      world.position.set((cx / width - 0.5) * viewW, -(cy / height - 0.5) * viewH, 0);
      world.scale.setScalar(((size / height) * viewH) / SPAN);
      if (!on) frame();
    },
    pointer(x, y) {
      if (x === null || y === undefined) {
        pointerLocal = null;
        tiltTX = tiltTY = 0;
        if (!on) frame();
        return false;
      }
      tiltTY = ((x / width) * 2 - 1) * 0.35;
      tiltTX = ((y / height) * 2 - 1) * 0.22;
      pointerLocal = scrollP < 0.3 ? hitAt(x, y) : null;
      if (!on) frame();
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
      if (!on) frame();
      return true;
    },
    scroll(p) {
      scrollP = p;
      if (!on) frame();
    },
    colors({ accent, ink }) {
      const a = new THREE.Color(accent);
      tones[2].copy(a);
      glyphOn[2].set(ink);
      particleLight.color.copy(a);
      glowMat.color.copy(a).lerp(new THREE.Color(0xffffff), 0.35);
      rim.color.copy(a);
      applyColors();
      if (!on) frame();
    },
    running(next) {
      if (next === on) return;
      on = next;
      if (on) {
        clock.getDelta();
        raf = requestAnimationFrame(frame);
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    dispose() {
      engine.running(false);
      [ringGeo, tailGeo, orbitGeo, beadGeo, bodyGeo, glyphGeo, particle.geometry].forEach((g) => g.dispose());
      [chrome, glowMat, orbitMat, bodyMat].forEach((m) => m.dispose());
      glyphMeshes.forEach((m) => (m?.material as THREE.Material | undefined)?.dispose());
      textures.forEach((t) => t.dispose());
      envTex.dispose();
      pmrem.dispose();
      bodies.dispose();
      glyphMeshes.forEach((m) => m?.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
  return engine;
}
