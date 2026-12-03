import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isFeatureEnabled } from "@/core/config/features";
import { requireSubject } from "@/core/config/subjects";
import { ShopPage } from "@/features/shop";

export const metadata: Metadata = { title: "Shop" };

export default async function Page({ params }: PageProps<"/[subject]/shop">) {
  if (!isFeatureEnabled("shop")) notFound();
  requireSubject((await params).subject);
  return <ShopPage />;
}
