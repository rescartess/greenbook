# features/greencat

The Greencat tab (owner request 5 Dec 2026), last in the side menu after Shop: the owner's live quiz-game site
Greencat, shown inside QuantumTest.

- `/[subject]/greencat`: page title and Greencat inside the page below it (owner: no link, no new tab).
- Greencat is a separate app (repo rescartess/sprig, on Render) and stays a separate website too. Nothing is copied:
  this page only frames it, so a fix to Greencat shows up here at once.
- The address is `GREENCAT_URL` in `core/config/greencat.ts` (later play.quantumtest.xyz, a DNS record at GoDaddy
  pointing to Render, to hide the Render address).
- Greencat allows only QuantumTest (and itself) to frame it, with its `frame-ancestors` header.
- Students are signed in automatically, always as students (owner request 5 Dec 2026: "automatically logged in as a
  student, no option as a teacher"). `GreencatFrame` loads Greencat with `?embed=qt`; when Greencat's page says
  `greencat:ready`, it answers only that frame, only at Greencat's address, with the student's QuantumTest login token
  (`quantumtest:login`). Greencat's server asks Supabase who that is (`/auth/v1/user`, plus `display_name` from
  `profiles`), then opens or makes that student's Greencat account and keeps the session in the tab (a cookie from
  another site doesn't reach a frame in Safari). Inside QuantumTest Greencat hides teacher sign-up and log-out.
- Teachers use Greencat's own site: "I'm a teacher" there takes a 6-digit one-time code the owner makes in Greencat
  Settings (each code works once, for 7 days); "I'm a student" there sends them to this tab.
- The tab is drawn in Greencat's green in every design (`standout` in `core/config/features.ts`, `.gc-tab`,
  `.gc-pill` in globals.css), same shape and place as the other tabs.
- Preview inside the app frame: `/dev/pages/greencat` (set NEXT_PUBLIC_GREENCAT_URL to a local Greencat to try it).
