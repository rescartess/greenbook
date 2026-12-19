"""Bigger app icons for the home screen (19 Dec 2026), cut the same way as app/apple-icon.png."""
import cv2, numpy as np, sys
src = open("black_hole.py").read().split("RGB, HOLE = load()")[0]
exec(src)
RGB, HOLE = load()
big = picture(0.22, 1.7, 1100)
check = on_black(picture(0.22, 1.7, 900), 180, 1.02)
old = cv2.imread("../../app/apple-icon.png")
print("same as the current apple icon? mean difference", float(np.abs(check.astype(int) - old.astype(int)).mean()))
out = "../../public/"
cv2.imwrite(out + "app-icon-192.png", on_black(big, 192, 1.02))
cv2.imwrite(out + "app-icon-512.png", on_black(big, 512, 1.02))
cv2.imwrite(out + "app-icon-maskable-512.png", on_black(big, 512, 0.8))
