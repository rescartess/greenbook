"use client";

import { useEffect, useRef } from "react";
import { GREENCAT_URL } from "@/core/config/greencat";
import { AUTH_ENABLED } from "@/core/config/supabase";
import { createBrowserDbClient } from "@/core/db/browser";

const GREENCAT_ORIGIN = new URL(GREENCAT_URL).origin;

/**
 * Greencat in a frame, signed in as the QuantumTest student (owner request 5 Dec 2026: "automatically
 * logged in as a student, no option as a teacher").
 *
 * Greencat's page says "greencat:ready"; we answer only that frame, only at Greencat's address, with
 * the student's QuantumTest login token. Greencat's server asks Supabase who the token belongs to and
 * opens (or makes) that student's Greencat account. `?embed=qt` tells Greencat to hide teacher
 * sign-up and log-out.
 */
export function GreencatFrame() {
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    async function onMessage(e: MessageEvent) {
      const target = frame.current?.contentWindow;
      if (!target || e.source !== target || e.origin !== GREENCAT_ORIGIN) return;
      if ((e.data as { type?: unknown } | null)?.type !== "greencat:ready") return;
      let token: string | undefined;
      if (AUTH_ENABLED) {
        // getSession refreshes an expired token first, so Greencat gets one that still works.
        const { data } = await createBrowserDbClient().auth.getSession();
        token = data.session?.access_token;
      }
      target.postMessage(token ? { type: "quantumtest:login", token } : { type: "quantumtest:signed-out" }, GREENCAT_ORIGIN);
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <iframe
      ref={frame}
      src={`${GREENCAT_URL}/?embed=qt`}
      title="Greencat"
      allow="clipboard-write; fullscreen"
      className="block h-[calc(100dvh-220px)] min-h-[560px] w-full border-0"
    />
  );
}
