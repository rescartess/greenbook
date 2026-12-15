# Pictures of the Winter design

The code that made the pictures in `public/winter/` (16 Dec 2026). Nothing here runs on the site.
Needs gcc, and Python with numpy, opencv-python and cairocffi.

Mountains (run in this folder):

    gcc -O3 -march=native -ffast-math terrain.c -o terrain -lm && ./terrain
    gcc -O3 -march=native -ffast-math render.c -o render -lm -lpthread && ./render 12300 -4600 900 58 1 -58 24 640
    python3 grade.py && python3 compose.py && python3 export.py

- `terrain.c` raises a range of peaks and wears it down with rivers and landslides.
- `render.c` looks at it from the valley and lights it: moonlight with shadows, and light from the sky.
- `grade.py` gives it night colors, `compose.py` adds mist and the pines, `export.py` writes the files.

Snow edge, icicles, fir branch and frost on the tabs: `python3 frost.py` (then copy the .webp files;
the fir branch is made smaller, 720 pixels wide).
