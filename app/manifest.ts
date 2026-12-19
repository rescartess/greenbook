import type { MetadataRoute } from "next";

/**
 * Lets students put QuantumTest on their phone's home screen (owner, 19 Dec 2026). Opened from there it fills the
 * screen without the browser's address bar and buttons. That is the only way to get "full screen" on an iPhone:
 * Safari on iPhone lets only videos go full screen, never a page. Android can do both. It opens on the home page,
 * like every visit (owner rule, 15 Dec 2026). Icons: scripts/logo-art/app_icons.py.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "QuantumTest",
    short_name: "QuantumTest",
    description: "Free SAT practice with a Bluebook-style test screen.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/app-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app-icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
