import type { Metadata } from "next";
import { PicturesPage } from "@/features/admin";

export const metadata: Metadata = { title: "Pictures", robots: { index: false } };

export default function Page() {
  return <PicturesPage />;
}
