"use client";

import { useEffect, useRef, useState } from "react";
import { useDesign, useDesignSettled } from "@/core/design/theme";

/**
 * Midnight (owner request 15 Dec 2026): the scene behind every Midnight page. A dark starry sky, the Earth
 * at night along the bottom of the screen turning very slowly (real coastlines and city lights, drawn by
 * WebGL from public/midnight/). The Earth is the only thing that moves (owner, 19 Dec 2026: "make everything
 * static except rotating earth"; the shooting stars are gone, they are in git history). Mounted by Shell and the login page; it
 * draws nothing in the other designs. Midnight is night only, so it keeps the page in dark mode. Less
 * motion: the Earth is drawn once.
 */
export function MidnightScene() {
  const { design } = useDesign();
  if (design !== "midnight") return null;
  return <Sky />;
}

const TURN_SECONDS = 600; // one full turn of the Earth: ten minutes
const TILT = 0.46; // looks down on the northern half, where most of the lights are
/** Pictures of the Earth a second: 30 (was 20 until 19 Dec 2026; owner: "make it smoother"). */
const FPS = 30;

const VERTEX = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
const EARTH = `precision highp float;
uniform vec2 res;uniform float R,topY,rot,dpr,drift;uniform sampler2D landT,lightsT,cloudT;
void main(){
 vec2 c=vec2(res.x*.5,topY-R);
 vec2 p=(gl_FragCoord.xy-c)/R;
 float r=length(p);
 float d=(r-1.)*R/dpr;
 float halo=r>1.?(exp(-d/6.)*.8+exp(-d/34.)*.3):0.;
 vec3 sky=vec3(.2,.46,1.)*halo;
 float inside=smoothstep(1.,1.-1.6*dpr/R,r);
 vec3 col=vec3(0.);
 if(r<1.){
  float z=sqrt(1.-r*r);
  vec3 n=vec3(p.x,p.y*cos(${TILT})-z*sin(${TILT}),p.y*sin(${TILT})+z*cos(${TILT}));
  float lat=degrees(asin(clamp(n.y,-1.,1.)));
  float lon=atan(n.x,n.z)+rot;
  /* the maps cover 75N to 15S, the part of the Earth this view can show */
  vec2 uv=vec2(lon/6.2831853+.5,(75.-lat)/90.);
  float band=step(0.,uv.y)*step(uv.y,1.);
  float land=texture2D(landT,uv).r*band;
  float li=texture2D(lightsT,uv).r*band;
  float glow=texture2D(lightsT,uv,2.2).r*band;
  float cloud=texture2D(cloudT,vec2(uv.x+drift,uv.y*.9+.05)).r;
  vec3 base=mix(vec3(.006,.013,.032),vec3(.030,.044,.072)*1.25,land);
  vec3 city=mix(vec3(1.,.52,.16),vec3(1.,.88,.68),smoothstep(.3,.95,li))*li*1.65+vec3(1.,.48,.14)*glow*.42;
  city*=1.-cloud*.55;
  float fres=pow(1.-z,2.4);
  col=base+vec3(.42,.52,.68)*cloud*.11+city*(1.-fres*.7);
  col+=vec3(.14,.34,.92)*fres*.62;
 }
 col+=vec3(.42,.66,1.)*exp(-pow(d/1.6,2.))*.6;
 vec3 outc=mix(sky,col,inside);
 float a=max(inside,clamp(halo+exp(-pow(d/1.6,2.))*.6,0.,1.));
 gl_FragColor=vec4(outc,a);
}`;

function Sky() {
  const stars = useRef<HTMLCanvasElement>(null);
  const earth = useRef<HTMLCanvasElement>(null);
  // Bumped when the graphics card was reset (phones do this after switching apps): a new canvas is made and
  // the Earth is set up again, instead of staying blank until the page is reloaded (found 19 Dec 2026).
  const [earthGen, setEarthGen] = useState(0);
  // The Earth starts after a design switch has finished playing (its first frames are the heaviest work here).
  const settled = useDesignSettled();

  // Night only: keep the page dark while Midnight is on (the switch is hidden in this design).
  useEffect(() => {
    const root = document.documentElement;
    const keepDark = () => {
      if (root.getAttribute("data-design") === "midnight" && root.getAttribute("data-theme") !== "dark") root.setAttribute("data-theme", "dark");
    };
    keepDark();
    const mo = new MutationObserver(keepDark);
    mo.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-design"] });
    return () => mo.disconnect();
  }, []);

  // The stars: drawn once, and again only when the canvas changes size (the scene is as tall as the window
  // with a phone's address bar hidden, so the bar sliding in and out while scrolling doesn't redraw them).
  useEffect(() => {
    const cv = stars.current;
    if (!cv) return;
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
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const count = Math.round((w * h) / 2600);
      for (let i = 0; i < count; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const big = rnd() > 0.965;
        const r = big ? 0.9 + rnd() * 0.8 : 0.25 + rnd() * 0.65;
        const a = (big ? 0.75 : 0.25 + rnd() * 0.55) * (1 - (y / h) * 0.35);
        const blue = rnd() > 0.6;
        g.fillStyle = blue ? `rgba(170,195,255,${a})` : `rgba(240,244,255,${a})`;
        if (big) {
          const gl = g.createRadialGradient(x, y, 0, x, y, r * 4);
          gl.addColorStop(0, `rgba(200,220,255,${a * 0.5})`);
          gl.addColorStop(1, "rgba(200,220,255,0)");
          g.save();
          g.fillStyle = gl;
          g.beginPath();
          g.arc(x, y, r * 4, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    };
    draw();
    let t = 0;
    const ro = new ResizeObserver(() => {
      window.clearTimeout(t);
      t = window.setTimeout(() => draw(), 150);
    });
    ro.observe(cv);
    // A browser may throw a canvas's picture away when memory runs low (phones, after switching apps).
    const again = () => draw(true);
    cv.addEventListener("contextrestored", again);
    return () => {
      ro.disconnect();
      cv.removeEventListener("contextrestored", again);
      window.clearTimeout(t);
    };
  }, []);

  // The Earth.
  useEffect(() => {
    const cv = earth.current;
    if (!cv || !settled) return;
    const lost = (e: Event) => e.preventDefault(); // asks the browser to give the context back
    const restored = () => setEarthGen((n) => n + 1);
    cv.addEventListener("webglcontextlost", lost);
    cv.addEventListener("webglcontextrestored", restored);
    const unlisten = () => {
      cv.removeEventListener("webglcontextlost", lost);
      cv.removeEventListener("webglcontextrestored", restored);
    };
    const gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return unlisten;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = 0;
    let ready = 0;
    let gone = false;
    let program: WebGLProgram | null = null;
    const U: Record<string, WebGLUniformLocation | null> = {};
    try {
      const sh = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
        return s;
      };
      program = gl.createProgram()!;
      gl.attachShader(program, sh(gl.VERTEX_SHADER, VERTEX));
      gl.attachShader(program, sh(gl.FRAGMENT_SHADER, EARTH));
      gl.linkProgram(program);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(program, "p");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      for (const k of ["res", "R", "topY", "rot", "dpr", "drift", "landT", "lightsT", "cloudT"]) U[k] = gl.getUniformLocation(program, k);
    } catch {
      return unlisten;
    }

    // 8K city lights where the screen and graphics card allow it; lighter maps on phones. WebP since 21 Dec 2026:
    // the same grey maps at a little over half the download (1.56 MB became 0.86 MB on a wide screen); a picture
    // of the Earth drawn from them matches the JPEG one to 54 dB. The .jpg files stay in public/midnight/ for
    // pages that were opened before that day; they can be deleted later.
    const wide = window.innerWidth >= 900;
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    const lightsSize = wide && maxTex >= 8192 ? "8k" : "4k";
    const landSize = wide && maxTex >= 4096 ? "4k" : "2k";
    const texture = (unit: number, src: string, wrapT: number) => {
      const tex = gl.createTexture();
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        if (gone) return;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT);
        const ext = gl.getExtension("EXT_texture_filter_anisotropic");
        if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number));
        ready++;
        if (ready === 3) {
          gl.uniform1i(U.landT, 0);
          gl.uniform1i(U.lightsT, 1);
          gl.uniform1i(U.cloudT, 2);
          cv.classList.add("on");
          draw();
          if (!still) raf = requestAnimationFrame(loop);
        }
      };
      img.src = src;
    };
    texture(0, `/midnight/land-${landSize}.webp`, gl.CLAMP_TO_EDGE);
    texture(1, `/midnight/lights-${lightsSize}.webp`, gl.CLAMP_TO_EDGE);
    texture(2, "/midnight/clouds.webp", gl.REPEAT);

    // Sharpness of the Earth. Wide screens: 1.25 picture pixels per screen pixel since 21 Dec 2026 (1.75 before),
    // about half as many pixels to fill 30 times a second; side by side on a 2x screen the city lights look the
    // same at normal size (/home/claude/shots/earth_compare.png, outside the repo). Phones stay at up to 1.5.
    const dpr = () => Math.min(wide ? 1.25 : 1.5, window.devicePixelRatio || 1);
    const fit = () => {
      cv.width = Math.round(cv.clientWidth * dpr());
      cv.height = Math.round(cv.clientHeight * dpr());
      gl.viewport(0, 0, cv.width, cv.height);
      if (ready === 3) draw();
    };
    // The turn follows the clock, so the Earth carries on where it was when the page changes.
    const draw = () => {
      const w = cv.width;
      const h = cv.height;
      const R = Math.max(w * 0.78, h * 1.9);
      const rot = 0.8 - ((Date.now() / 1000) % TURN_SECONDS) / TURN_SECONDS * Math.PI * 2;
      gl.uniform2f(U.res, w, h);
      gl.uniform1f(U.R, R);
      gl.uniform1f(U.topY, h * 0.7);
      gl.uniform1f(U.rot, rot);
      gl.uniform1f(U.dpr, dpr());
      // the clouds drift a little faster than the ground turns
      gl.uniform1f(U.drift, ((Date.now() / 1000) % 3600) / 3600);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      // A few ms of slack: frames never arrive exactly on time, and without it a frame that came 0.1 ms
      // early was skipped, so every so often the Earth waited one refresh longer and moved in a jerk.
      // With it the Earth is drawn every 2nd refresh on a 60 Hz screen, every 4th on 120 Hz, every 5th on 144 Hz:
      // always the same rhythm. It keeps turning while the page scrolls (owner, 19 Dec 2026: "keep the earth
      // moving all the time"; holding it still during a scroll made it jump when the scroll ended).
      if (document.hidden || now - last < 1000 / FPS - 4) return;
      last = now;
      draw();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    fit();
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      unlisten();
      // The context is left alone: React may start this effect again on the same canvas.
    };
  }, [earthGen, settled]);

  return (
    <div aria-hidden="true" className="mn-scene pointer-events-none fixed inset-0 overflow-hidden">
      <canvas ref={stars} className="absolute inset-0 h-full w-full" />
      <canvas key={earthGen} ref={earth} className="mn-earth absolute inset-x-0 bottom-0 w-full" />
    </div>
  );
}
