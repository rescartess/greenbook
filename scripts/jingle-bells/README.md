# Jingle Bells, our own orchestra recording

The code that made `public/music/jingle-bells-orchestra.mp3` (16 Dec 2026). Nothing here runs on the site.
The tune is J. L. Pierpont's (1857, public domain), the arrangement is ours, and the sounds are recordings of
real instruments from VSCO 2 Community Edition (CC0): https://github.com/sgossner/VSCO-2-CE, cloned into this
folder as `vsco-2-ce`. Needs Python with numpy and soundfile, and ffmpeg.

    python3 jingle.py && python3 retune.py && python3 make.py

- `jingle.py` loads the instruments, `retune.py` corrects notes that were recorded out of tune,
  `make.py` holds the score, plays it, and mixes it.
