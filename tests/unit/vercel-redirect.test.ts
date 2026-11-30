import { describe, expect, it } from "vitest";
import config, { VERCEL_HOST } from "../../next.config";

const matches = (host: string) => new RegExp(`^${VERCEL_HOST}$`).test(host);

describe("old Vercel addresses send visitors to quantumtest.xyz", () => {
  it("matches every vercel.app address and nothing else", () => {
    expect(matches("greenbook-alpha.vercel.app")).toBe(true);
    expect(matches("greenbook-k3j2h1-rescartess-projects.vercel.app")).toBe(true);
    expect(matches("www.quantumtest.xyz")).toBe(false);
    expect(matches("quantumtest.xyz")).toBe(false);
    expect(matches("localhost:3000")).toBe(false);
    expect(matches("vercel.app.evil.example")).toBe(false);
  });

  it("keeps the page the visitor asked for", async () => {
    const rules = (await config.redirects?.()) ?? [];
    expect(rules).toEqual([
      { source: "/:path*", has: [{ type: "host", value: VERCEL_HOST }], destination: "https://www.quantumtest.xyz/:path*", permanent: true },
    ]);
  });
});
