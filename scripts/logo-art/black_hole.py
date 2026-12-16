"""Turns black-hole.c's render into the site's pictures. Run in this folder; see README.md."""
import cv2
import numpy as np

SITE = "../../"
N = 1600
TILT = 40  # degrees: this is what makes the ring the tail of the Q


def load():
    a = np.fromfile("full.raw", np.float32).reshape(N, N, 4)
    m = cv2.getRotationMatrix2D((N / 2 - 0.5, N / 2 - 0.5), -TILT, 1)
    turn = lambda x: cv2.warpAffine(x, m, (N, N), flags=cv2.INTER_LINEAR)
    return np.maximum(turn(a[..., :3].copy()), 0), np.clip(turn(a[..., 3].copy()), 0, 1)


def picture(glow, light, size):
    """The black hole, see-through around it and solid black inside the ring. Returns BGRA."""
    small = cv2.resize(RGB, (N // 4, N // 4), interpolation=cv2.INTER_AREA)
    halo = sum(cv2.GaussianBlur(small, (0, 0), N / 4 * s) * w for s, w in ((0.006, 0.6), (0.02, 0.3), (0.05, 0.15)))
    x = RGB + glow * cv2.resize(halo, (N, N), interpolation=cv2.INTER_CUBIC)
    t = np.clip(np.clip(1 - np.exp(-x * light), 0, 1) ** 0.5 - 0.06, 0, 1) / 0.94
    alpha = t.max(2)
    out = alpha + (1 - alpha) * cv2.GaussianBlur(HOLE, (0, 0), 1.2)
    k, x0, y0 = 1120, 322, 278
    pm = np.dstack([t[..., ::-1], out])[y0 : y0 + k, x0 : x0 + k]
    i = np.arange(k)
    edge = np.minimum(np.minimum.outer(i, i), np.minimum.outer(i[::-1], i[::-1]))
    pm = pm * np.clip(edge / 70, 0, 1)[..., None]
    pm = cv2.resize(pm.astype(np.float32), (size, size), interpolation=cv2.INTER_AREA)
    pm[..., :3] /= np.maximum(pm[..., 3:], 1e-4)
    return (np.clip(pm, 0, 1) * 255 + 0.5).astype(np.uint8)


def on_black(im, n, zoom):
    """A black square with the Q in the middle: the browser tab and the phone icon."""
    rgb = im[..., :3].astype(np.float32) * im[..., 3:] / 255
    big = int(n * zoom)
    rgb = cv2.resize(rgb, (big, big), interpolation=cv2.INTER_AREA)
    m = np.float32([[1, 0, round(n / 2 - big * 0.497)], [0, 1, round(n / 2 - big * 0.502)]])
    return np.clip(cv2.warpAffine(rgb, m, (n, n)), 0, 255).astype(np.uint8)


RGB, HOLE = load()
small = picture(0.06, 2.6, 360)
cv2.imwrite(SITE + "public/logo/black-hole-q.webp", small, [cv2.IMWRITE_WEBP_QUALITY, 90])
cv2.imwrite(SITE + "app/icon.png", on_black(small, 96, 1.12))
cv2.imwrite(SITE + "app/apple-icon.png", on_black(picture(0.22, 1.7, 900), 180, 1.02))
