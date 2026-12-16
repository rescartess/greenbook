# The QuantumTest logo

The code that made the logo (16 Dec 2026). Nothing here runs on the site.
Needs gcc, and Python with numpy, opencv-python, fonttools and brotli.

The black hole (run in this folder; `full.raw` is 40 MB, don't commit it):

    gcc -O3 -march=native -ffast-math -fopenmp black-hole.c -o black-hole -lm
    ./black-hole 1600 3 7 1.6 6.8 4.4 8.6 .9 1.6 0.75 0 0 0 > full.raw
    python3 black_hole.py

- `black-hole.c` follows light around a black hole with a glowing disk. It is our own picture, not a photo.
- `black_hole.py` tilts it by 40 degrees, so the disk becomes the tail of a Q, and writes
  `public/logo/black-hole-q.webp`, `app/icon.png` and `app/apple-icon.png`.

The letters: `python3 logo.py outfit-latin-wght-normal.woff2` (the font from `@fontsource-variable/outfit`, free
to use, OFL) turns "UANTUMTEST" into shapes. The site uses the `small` cut, a little thicker than the big logo,
in `core/design/ui/Logo.tsx`.
