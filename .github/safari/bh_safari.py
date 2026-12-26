# TEST BRANCH ONLY. The home page in the Mac's real Safari: does the copied picture reach the screen?
import json, subprocess, time, urllib.request, os
os.makedirs('out', exist_ok=True)
def call(m, p, b=None):
    r = urllib.request.Request('http://127.0.0.1:4444' + p, data=None if b is None else json.dumps(b).encode(), method=m, headers={'Content-Type': 'application/json'})
    return json.loads(urllib.request.urlopen(r, timeout=90).read())['value']
subprocess.run('defaults write com.apple.universalaccess reduceMotion -bool false; defaults write com.apple.Accessibility ReduceMotionEnabled -bool false; sudo safaridriver --enable', shell=True)
d = subprocess.Popen(['safaridriver', '-p', '4444']); time.sleep(3)
s = call('POST', '/session', {'capabilities': {'alwaysMatch': {'browserName': 'safari'}}}); P = '/session/' + s['sessionId']
print('===== real Safari', s['capabilities'].get('browserVersion'))
js = lambda x: call('POST', P + '/execute/sync', {'script': x, 'args': []})
try:
    call('POST', P + '/window/rect', {'x': 0, 'y': 25, 'width': 1024, 'height': 740})
    for way in ('copy', 'direct'):
        call('POST', P + '/url', {'url': 'http://localhost:3123/privacy'}); js(f"localStorage.setItem('blackhole','{way}')")
        call('POST', P + '/url', {'url': 'http://localhost:3123/'})
        for i in range(8):
            time.sleep(0.75); subprocess.run(['screencapture', '-x', f'out/safari-{way}-{i}.png'])
        print(way, js("const c=document.querySelector('.eh-void canvas');return JSON.stringify({canvas:c.width+'x'+c.height,void:document.querySelector('.eh-void').style.display})"))
finally:
    call('DELETE', P); d.terminate()
