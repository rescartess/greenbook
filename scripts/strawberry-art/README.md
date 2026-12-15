# Pictures of the Strawberry design

The code that made the pictures in `public/strawberry/` (16 Dec 2026). Nothing here runs on the site.
Needs gcc, and Python with numpy and opencv-python. Run in this folder:

    gcc -O3 -march=native -ffast-math field.c -o field -lm -lpthread && ./field 1 0 && ./field 1 1
    python3 sky.py && python3 export.py

- `field.c` plants a field of pink flowers with one path through it (`1 0` by day, `1 1` by night).
- `sky.py` draws the day's clouds and the glow of the Milky Way.
- `fg.py` and `export.py` give the colors, the haze towards the horizon and the stars, and write the files.

The owner's two photos were only the idea; nothing is copied from them.
