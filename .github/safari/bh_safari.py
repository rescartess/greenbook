# TEST BRANCH ONLY. Which part of the home page keeps the black hole off the screen in the Mac's real Safari.
import json, subprocess, time, urllib.request, os
from PIL import Image
os.makedirs('out', exist_ok=True)
def call(m, p, b=None):
    r = urllib.request.Request('http://127.0.0.1:4444' + p, data=None if b is None else json.dumps(b).encode(), method=m, headers={'Content-Type': 'application/json'})
    return json.loads(urllib.request.urlopen(r, timeout=90).read())['value']
subprocess.run('defaults write com.apple.universalaccess reduceMotion -bool false; defaults write com.apple.Accessibility ReduceMotionEnabled -bool false; sudo safaridriver --enable', shell=True)
d = subprocess.Popen(['safaridriver', '-p', '4444']); time.sleep(3)
s = call('POST', '/session', {'capabilities': {'alwaysMatch': {'browserName': 'safari'}}}); P = '/session/' + s['sessionId']
js = lambda x: call('POST', P + '/execute/sync', {'script': x, 'args': []})
def lit(f):
    im = Image.open(f).convert('RGB'); w, h = im.size
    px = list(im.crop((int(.15*w), int(.2*h), int(.85*w), int(.75*h))).resize((400, 220)).getdata()); return round(100 * sum(max(p) > 40 for p in px) / len(px), 1)
def shot(name, wait=3.5):
    time.sleep(wait); f = f'out/s-{name}.png'; subprocess.run(['screencapture', '-x', f]); return lit(f)
try:
    call('POST', P + '/window/rect', {'x': 0, 'y': 25, 'width': 1024, 'height': 740})
    print('===== real Safari', s['capabilities'].get('browserVersion'))
    call('POST', P + '/url', {'url': 'http://localhost:3123/'}); print('site', 'on screen', shot('site', 4))
    for v in 'asis noblur noskip nobloom noend nofixed nobg bare alpha power aa keep plain solid noro once copy bare,plain noblur,nobloom asis'.split():
        call('POST', P + '/url', {'url': 'http://localhost:8123/home.html?' + v})
        on = shot(v.replace(',', '+')); print(f'{v:16} on screen {on:5}%   drawn', js('return JSON.stringify(window.stat)'), flush=True)
finally:
    call('DELETE', P); d.terminate()
