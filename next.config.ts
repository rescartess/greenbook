import type { NextConfig } from "next";

/**
 * Security headers on every page (owner request 28 Nov 2026):
 * - no other site may show QuantumTest inside a frame (stops click tricks),
 * - browsers always use HTTPS, never guess file types, and share only the site name when leaving,
 * - no camera, microphone or location; full screen only for our own test screen.
 */
const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), fullscreen=(self)" },
];

/** Any address Vercel gives the project ("greenbook-alpha.vercel.app", "greenbook-abc123-….vercel.app"). */
export const VERCEL_HOST = "(?<vercel>.+)\\.vercel\\.app";
const SITE_URL = "https://www.quantumtest.xyz";

const nextConfig: NextConfig = {
  // Don't announce which framework runs the site ("X-Powered-By: Next.js").
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  // Every Vercel address (greenbook-alpha.vercel.app and the per-build ones) sends visitors to the real
  // address, keeping the page and query (owner request 30 Nov 2026: Microsoft Edge flagged the old
  // vercel.app address as unsafe; the site itself is clean). The addresses can't be deleted without
  // breaking old links, so they point here instead.
  async redirects() {
    return [{ source: "/:path*", has: [{ type: "host", value: VERCEL_HOST }], destination: `${SITE_URL}/:path*`, permanent: true }];
  },
};

export default nextConfig;
