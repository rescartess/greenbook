import { Suspense } from "react";
import { SQB_CREDIT } from "@/core/config/practice";
import type { SubjectSlug } from "@/core/config/subjects";
import { BtnLink, CardSkeleton, Empty, PageTitle } from "@/core/shell";
import { getCurrentUser } from "@/features/auth";
import { getMistakes } from "../queries";
import { groupByPractice, type MistakePractice } from "../schema";
import { MistakeQuestions } from "./MistakeQuestions";

/** All mistakes from one practice (a topic or a test), to open and try again. */
export function MistakeSetPage({ subject, practiceKey }: { subject: SubjectSlug; practiceKey: Promise<string> }) {
  return (
    <Suspense fallback={<CardSkeleton className="h-96" />}>
      <Practice subject={subject} practiceKey={practiceKey} />
    </Suspense>
  );
}

async function Practice({ subject, practiceKey }: { subject: SubjectSlug; practiceKey: Promise<string> }) {
  const key = await practiceKey;
  const [user, mistakes] = await Promise.all([getCurrentUser(), getMistakes(subject)]);
  const practice = groupByPractice(mistakes).find((p) => p.key === key);
  return <MistakeSetView subject={subject} practice={practice ?? null} studentName={user.name} />;
}

export function MistakeSetView({ subject, practice, studentName }: { subject: SubjectSlug; practice: MistakePractice | null; studentName: string }) {
  const back = { href: `/${subject}/mistakes`, label: "Mistakes" };
  if (!practice) {
    return (
      <>
        <PageTitle title="No mistakes left here" back={back} subjectSwitch={false} />
        <Empty title="Cleared." action={<BtnLink href={`/${subject}/mistakes`}>Back to Mistakes</BtnLink>}>
          Every one. Not bad.
        </Empty>
      </>
    );
  }
  const n = practice.items.length;
  return (
    <>
      <PageTitle
        title={practice.title}
        back={back}
        subjectSwitch={false}
        subtitle={`${practice.label}. ${n} left. Right twice and they’re gone.`}
      />
      <MistakeQuestions list={practice.items} title={practice.title} studentName={studentName} />
      {practice.collection === "sqb" ? <p className="mt-8 max-w-2xl text-[13px] text-graphite">{SQB_CREDIT}</p> : null}
    </>
  );
}
