# features/greencat

The Greencat tab (owner request 5 Dec 2026), last in the side menu after Shop: the owner's live quiz-game site
Greencat, shown inside QuantumTest.

- `/[subject]/greencat`: page title and Greencat inside the page below it (owner: no link, no new tab).
- Greencat is a separate app (repo rescartess/sprig, on Render) and stays a separate website too. Nothing is copied:
  this page only frames it, so a fix to Greencat shows up here at once.
- The address is `GREENCAT_URL` in `core/config/greencat.ts`. It should be play.quantumtest.xyz (a DNS record at
  GoDaddy pointing to Render): the Render address stays hidden, and Greencat's sign-in works inside the frame in every
  browser (a login cookie reaches a frame only when both are on the same site).
- Greencat allows only QuantumTest (and itself) to frame it, with its `frame-ancestors` header.
- Greencat has its own accounts; students sign in to it once inside the frame.
- Preview inside the app frame: `/dev/pages/greencat` (set NEXT_PUBLIC_GREENCAT_URL to a local Greencat to try it).
