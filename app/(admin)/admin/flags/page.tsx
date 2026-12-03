import type { Metadata } from "next";
import { FlagsPage } from "@/features/admin";

export const metadata: Metadata = { title: "Flagged" };

export default function Page() {
  return <FlagsPage />;
}
