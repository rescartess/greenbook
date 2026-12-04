import type { Metadata } from "next";
import { PausedPage } from "@/features/auth";

export const metadata: Metadata = { title: "Account paused", robots: { index: false } };

export default function Page() {
  return <PausedPage />;
}
