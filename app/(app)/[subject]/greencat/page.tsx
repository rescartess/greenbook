import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isFeatureEnabled } from "@/core/config/features";
import { requireSubject } from "@/core/config/subjects";
import { GreencatPage } from "@/features/greencat";

export const metadata: Metadata = { title: "Greencat" };

export default async function Page({ params }: PageProps<"/[subject]/greencat">) {
  if (!isFeatureEnabled("greencat")) notFound();
  requireSubject((await params).subject);
  return <GreencatPage />;
}
