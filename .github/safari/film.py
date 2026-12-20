# TEST BRANCH ONLY. Films the design switch in a real Safari on a GitHub Mac, once for each way of showing
# Strawberry and Winter (data-qt-variant), so the frames can be looked at afterwards.
import json, os, subprocess, sys, threading, time, urllib.request, urllib.error

OUT = "out"
os.makedirs(OUT, exist_ok=True)
BASE = "http://127.0.0.1:4444"
URL = "http://localhost:3123/dev/pages/dashboard-worn"
info = {"clips": []}

def sh(cmd, timeout=60):
    try:
        r = subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=timeout)
        return (r.stdout + r.stderr).strip()
    except Exception as e:
        return f"ERR {e}"

def call(method, path, body=None, timeout=90):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(BASE + path, data=data, method=method, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode() or "{}").get("value")
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{method} {path}: {e.code} {e.read().decode()[:500]}")

def save():
    with open(f"{OUT}/info.json", "w") as f:
        json.dump(info, f, indent=1)

info["macos"] = sh("sw_vers")
info["safari"] = sh('/usr/libexec/PlistBuddy -c "Print CFBundleShortVersionString" /Applications/Safari.app/Contents/Info.plist')
info["display"] = sh("system_profiler SPDisplaysDataType | grep -i -E 'resolution|chipset|metal|vendor|displays|type'")
FFMPEG = os.environ.get("FFMPEG", "")
info["ffmpeg"] = FFMPEG if FFMPEG and os.path.exists(FFMPEG) else sh("which ffmpeg")
info["reduceMotion_before"] = sh("defaults read com.apple.universalaccess reduceMotion")
info["reduceMotion_write"] = sh("defaults write com.apple.universalaccess reduceMotion -bool false; defaults write com.apple.Accessibility ReduceMotionEnabled -bool false; defaults read com.apple.universalaccess reduceMotion")
print(json.dumps(info, indent=1)); save()

# ---- which way of filming the screen works here ----
info["screenshot_test"] = sh(f"screencapture -x {OUT}/screen-test.png; ls -la {OUT}/screen-test.png")
FF = info["ffmpeg"] if info["ffmpeg"] and "/" in info["ffmpeg"] and not info["ffmpeg"].startswith("ERR") else ""
SCREEN, RATE = "", "60"
if FF:
    info["ff_devices"] = sh(f'"{FF}" -hide_banner -f avfoundation -list_devices true -i "" 2>&1 | tail -14')
    for line in info["ff_devices"].splitlines():
        if "Capture screen 0" in line:
            SCREEN = line.split("Capture screen 0")[0].rstrip().rstrip("]").split("[")[-1]
    for rate in ("60", "30"):
        if not SCREEN: break
        info[f"ff_test_{rate}"] = sh(f'"{FF}" -v error -y -f avfoundation -framerate {rate} -capture_cursor 1 -i "{SCREEN}:none" -t 2 -c:v libx264 -preset ultrafast -crf 24 -pix_fmt yuv420p {OUT}/video-test.mp4 2>&1 | tail -5; ls -la {OUT}/video-test.mp4', timeout=40)
        if os.path.exists(f"{OUT}/video-test.mp4") and os.path.getsize(f"{OUT}/video-test.mp4") > 20000:
            RATE = rate; break
        SCREEN = SCREEN if rate == "60" else ""
VIDEO = bool(FF and SCREEN and os.path.exists(f"{OUT}/video-test.mp4") and os.path.getsize(f"{OUT}/video-test.mp4") > 20000)
info["film_with"] = f"ffmpeg screen {SCREEN} at {RATE}" if VIDEO else "screenshots"
print("film with:", info["film_with"]); save()

class Film:
    def __init__(self, name, seconds=15):
        self.name, self.seconds, self.proc, self.thread, self.stop = name, seconds, None, None, False
    def start(self):
        if VIDEO:
            self.proc = subprocess.Popen([FF, "-v", "error", "-y", "-f", "avfoundation", "-framerate", RATE, "-capture_cursor", "1", "-i", f"{SCREEN}:none", "-t", str(self.seconds), "-c:v", "libx264", "-preset", "ultrafast", "-crf", "18", "-pix_fmt", "yuv420p", f"{OUT}/raw_{self.name}.mp4"], stdin=subprocess.PIPE)
        else:
            os.makedirs(f"{OUT}/{self.name}", exist_ok=True)
            def loop():
                t0, i = time.time(), 0
                while not self.stop and time.time() - t0 < self.seconds:
                    subprocess.run(["screencapture", "-x", "-t", "jpg", f"{OUT}/{self.name}/f_{i:03d}_{time.time() - t0:.2f}.jpg"])
                    i += 1
            self.thread = threading.Thread(target=loop); self.thread.start()
    def wait(self):
        if self.proc:
            try: self.proc.wait(timeout=self.seconds + 25)
            except subprocess.TimeoutExpired: self.proc.kill()
        if self.thread:
            self.thread.join()

sh("sudo safaridriver --enable")
drv = subprocess.Popen(["safaridriver", "-p", "4444"], stdout=open(f"{OUT}/driver.log", "w"), stderr=subprocess.STDOUT)
time.sleep(3)
s = call("POST", "/session", {"capabilities": {"alwaysMatch": {"browserName": "safari"}}})
P = f"/session/{s['sessionId']}"
info["session"] = {k: s.get("capabilities", {}).get(k) for k in ("browserName", "browserVersion", "platformName")}

def js(script, args=None):
    return call("POST", P + "/execute/sync", {"script": script, "args": args or []})

def open_in(design):
    call("POST", P + "/url", {"url": URL})
    js(f"localStorage.setItem('design', '{design}'); localStorage.setItem('theme', 'light'); sessionStorage.setItem('music', 'off');")
    call("POST", P + "/url", {"url": URL})
    time.sleep(7)

def chip(label):
    el = call("POST", P + "/element", {"using": "xpath", "value": f"//button[@role='radio' and contains(normalize-space(.), '{label}')]"})
    return list(el.values())[0]

def switch(name, label, variant, film_it=True, slow="0.14"):
    """Film one press of a design chip (in slow motion: the test Mac draws only a few frames a second)."""
    clip = {"name": name, "to": label, "variant": variant}
    try:
        eid = chip(label)
        js("""
          arguments[0].scrollIntoView({block: 'center'});
          const root = document.documentElement;
          if (arguments[1]) root.setAttribute('data-qt-variant', arguments[1]); else root.removeAttribute('data-qt-variant');
          if (arguments[2]) root.setAttribute('data-qt-slow', arguments[2]); else root.removeAttribute('data-qt-slow');
          if (matchMedia('(prefers-reduced-motion: reduce)').matches) root.setAttribute('data-qt-force', '');
          window.__log = []; window.__t0 = performance.now();
          window.__mo && window.__mo.disconnect();
          window.__mo = new MutationObserver(() => window.__log.push([Math.round(performance.now() - window.__t0), root.getAttribute('data-qt-fx'), ['data-qt-bare','data-qt-light','data-qt-hole','data-qt-clear'].filter(a => root.hasAttribute(a)).join('+'), root.dataset.design || 'default']));
          window.__mo.observe(root, {attributes: true, attributeFilter: ['data-qt-fx', 'data-qt-bare', 'data-design']});
          window.__errs = window.__errs || []; window.onerror = (m) => { window.__errs.push(String(m)); };
        """, [{"element-6066-11e4-a52e-4f735466cecf": eid}, variant, slow])
        time.sleep(1.0)
        film = Film(name) if film_it else None
        t_film = time.time()
        if film: film.start()
        time.sleep(1.5)
        clip["click_after_film_start"] = round(time.time() - t_film, 2)
        clip["click_on_page_clock"] = js("return Math.round(performance.now() - window.__t0)")
        call("POST", P + f"/element/{eid}/click", {})
        for _ in range(60):
            time.sleep(0.5)
            st = js("const r = document.documentElement; return [r.getAttribute('data-qt-fx'), r.hasAttribute('data-qt-bare'), window.__log.length]")
            if st[0] is None and not st[1] and st[2] >= 2: break
        clip["done_after_film_start"] = round(time.time() - t_film, 2)
        time.sleep(1.2)
        if film:
            if film.proc and film.proc.poll() is None:
                try:
                    film.proc.communicate(input=b"q", timeout=10)
                except Exception:
                    film.proc.kill()
            film.wait()
        clip["after"] = js("""
          const root = document.documentElement;
          return {log: window.__log, errs: window.__errs, design: root.dataset.design || 'default', fx: root.getAttribute('data-qt-fx'), bare: root.hasAttribute('data-qt-bare'),
                  layer: !!document.querySelector('.qt-fx'), mainVis: getComputedStyle(document.querySelector('main')).visibility,
                  active: document.activeElement ? document.activeElement.tagName + ':' + (document.activeElement.textContent || '').trim().slice(0, 16) : null};
        """)
    except Exception as e:
        clip["error"] = str(e)[:600]
    print(json.dumps(clip)); info["clips"].append(clip); save()

try:
    call("POST", P + "/window/rect", {"x": 0, "y": 25, "width": 1024, "height": 740})
    info["window"] = call("GET", P + "/window/rect")
    open_in("winter")
    info["page"] = js("return {ua: navigator.userAgent, vt: typeof document.startViewTransition, design: document.documentElement.dataset.design || 'default', w: innerWidth, h: innerHeight, dpr: devicePixelRatio, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, vis: document.visibilityState, chips: [...document.querySelectorAll('[role=radio]')].map(e => e.textContent.trim()).filter(Boolean)}")
    print(json.dumps(info["page"])); save()
    # Warm up: the first presses are slow while the test site compiles.
    switch("warm1", "Strawberry", "bare", film_it=False, slow="")
    time.sleep(2)
    switch("warm2", "Winter", "bare", film_it=False, slow="")
    time.sleep(2)
    variants = (sys.argv[1] if len(sys.argv) > 1 else "light,hole,holeclear,clear,bare").split(",")
    for v in variants:
        switch(f"{v}_to_strawberry", "Strawberry", v)
        time.sleep(2)
        switch(f"{v}_to_winter", "Winter", v)
        time.sleep(2)
    switch("lens_to_blue", "Blue", "")
    time.sleep(2)
    switch("ink_to_midnight", "Midnight", "")
finally:
    save()
    try: call("DELETE", P)
    except Exception as e: print("close", e)
    drv.terminate()
if VIDEO:
    for c in info["clips"]:
        raw = f"{OUT}/raw_{c['name']}.mp4"
        if os.path.exists(raw):
            sh(f'"{FF}" -v error -y -i {raw} -vf scale=1280:-2 -c:v libx264 -preset medium -crf 28 -pix_fmt yuv420p {OUT}/{c["name"]}.mp4', timeout=240)
            os.remove(raw)
else:
    sh(f"sips -Z 1100 -s formatOptions 55 {OUT}/*/*.jpg", timeout=300)
for junk in ("video-test.mp4", "video-test.mov"):
    if os.path.exists(f"{OUT}/{junk}"): os.remove(f"{OUT}/{junk}")
print(sh(f"ls -la {OUT}; du -sh {OUT}"))
