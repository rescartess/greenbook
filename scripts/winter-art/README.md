# Pictures of the Winter design

The code that made the pictures in `public/winter/` (16 Dec 2026). Nothing here runs on the site.
Needs gcc, and Python with numpy, opencv-python and cairocffi.

The land (run in this folder):

    gcc -O3 -march=native -ffast-math plain.c -o plain -lm -lpthread && ./plain 1
    python3 grade.py && python3 export.py

- `plain.c` raises a wide snow plain with a low, far range on the horizon and a few tiny pines, and lights it.
- `grade.py` gives it night colors, `export.py` writes `snowfield-*.webp`.

The first version of 16 Dec 2026 had big mountains close by; its code is in git history.

Snow edge, icicles, fir branch and frost on the tabs: `python3 frost.py` (then copy the .webp files;
the fir branch is made smaller, 720 pixels wide).
