# Marketing

The public pages: the home page ("Event horizon", `EventHorizon.tsx`) and Privacy / Terms (`LegalPage.tsx`).

- Home page: a black hole drawn by a WebGL shader (`event-horizon.ts`), the fall inside, then the name, the reel of SAT dates (`core/config/sat-dates.ts`), a live countdown, four short lines and "Begin the journey". Styles in `event-horizon.css` (all classes `eh-`).
- Safari and other WebKit browsers: the shader draws off the page and each frame is copied onto a 2D canvas (`way = "copy"` in `EventHorizon.tsx`); other browsers draw straight onto the page's canvas. `localStorage.blackhole = "copy"` / `"direct"` picks by hand.
- `gl-report.ts` + `app/gl-report/route.ts`: the one nameless note WebKit browsers send about how the drawing went (a `gl-report` line in the server log).
- Approved sample: https://claude.ai/artifact/NT6PKdyG4cKrBJ5a6rDUNc
