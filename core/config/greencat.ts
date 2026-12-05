/**
 * Greencat, the owner's live quiz-game site (owner request 5 Dec 2026: "I want this to be inside
 * that QuantumTest ... and we will also keep the separate website").
 *
 * Greencat is its own app (its own code and server, repo rescartess/sprig, hosted on Render). The
 * Greencat tab shows it inside QuantumTest in a frame, so there is one Greencat to keep up to date.
 * Greencat lets only these sites frame it (its `frame-ancestors` header).
 *
 * The address should be on our own domain (play.quantumtest.xyz): then the frame doesn't show the
 * Render address, and Greencat's sign-in works inside the frame in every browser, because browsers
 * send a site's login cookie into a frame only when both pages are on the same site.
 */
export const GREENCAT_URL = process.env.NEXT_PUBLIC_GREENCAT_URL || "https://greencat.onrender.com";
