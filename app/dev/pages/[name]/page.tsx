import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ComponentType } from "react";
import { FlagsPreview } from "@/features/admin";
import { DashboardPreview } from "@/features/dashboard";
import { FullTestsPreview } from "@/features/full-tests";
import { GreencatPreview } from "@/features/greencat";
import { MistakeSetPreview, MistakesPreview } from "@/features/mistakes";
import { MonthlyPreview, PracticeResultsPreview } from "@/features/practice";
import { ResultPreview, ResultsPreview } from "@/features/results";
import { ShopPreview } from "@/features/shop";
import { MathTopicsPreview, TopicPreview, TopicsPreview } from "@/features/topics";

export const metadata: Metadata = { title: "Page preview", robots: { index: false } };

/** Local-only previews of the pages around the exam, with made-up data. Hidden in production. */
const PAGES: Record<string, ComponentType> = {
  topics: TopicsPreview,
  "math-topics": MathTopicsPreview,
  topic: TopicPreview,
  "full-tests": FullTestsPreview,
  results: ResultsPreview,
  result: ResultPreview,
  mistakes: MistakesPreview,
  "mistake-set": MistakeSetPreview,
  monthly: MonthlyPreview,
  "practice-result": PracticeResultsPreview,
  flags: FlagsPreview,
  "dashboard-worn": () => <DashboardPreview worn />,
  shop: ShopPreview,
  greencat: GreencatPreview,
};

export default function Page({ params }: { params: Promise<{ name: string }> }) {
  return (
    <Suspense>
      <Preview name={params.then((p) => p.name)} />
    </Suspense>
  );
}

async function Preview({ name }: { name: Promise<string> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const Chosen = PAGES[await name];
  if (!Chosen) notFound();
  return <Chosen />;
}
