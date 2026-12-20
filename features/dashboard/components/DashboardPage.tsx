import { connection } from "next/server";
import { Suspense } from "react";
import { SUBJECTS, type SubjectSlug } from "@/core/config/subjects";
import { cn } from "@/core/design/ui";
import { Card, PageTitle } from "@/core/shell";
import { getCurrentUser } from "@/features/auth";
import { BioEditor, ColorSettings, getLook } from "@/features/profile";
import { getBanner, getDashboard, getLeaderboard, type DashboardData } from "../queries";
import { RankingCard } from "./RankingCard";
import { ProfileBanner } from "./ProfileBanner";
import { pickRoast } from "../roasts";
import { RoastCard } from "./RoastCard";

/** An SAT section is scored from 200 to 800 (English and Math alike). */
const SCALE_MIN = 200;
const SCALE_MAX = 800;

/**
 * The dashboard frame shows at once and each part arrives when its own numbers are ready (21 Dec 2026, owner:
 * "make the page even smoother and less heavy and faster"): the banner, the leaderboard, the roast and the look
 * card no longer wait for each other. Every waiting box has the size of what comes, so nothing jumps.
 */
export function DashboardPage({ subject }: { subject: SubjectSlug }) {
  return (
    <>
      <PageTitle
        title="Dashboard"
        subtitle={SUBJECTS[subject].name}
      />
      <Suspense fallback={null}>
        <FirstTimeNote subject={subject} />
      </Suspense>
      <DashboardGrid
        top={
          <Suspense fallback={<BannerLoading />}>
            <BannerPart subject={subject} />
          </Suspense>
        }
        ranking={
          <Suspense fallback={<LoadingBox className="h-[332px]" />}>
            <RankingPart subject={subject} />
          </Suspense>
        }
        roast={
          <Suspense fallback={<LoadingBox className="h-[167px] sm:h-[147px] lg:h-auto" />}>
            <RoastPart />
          </Suspense>
        }
        design={
          <Suspense fallback={<LoadingBox className="h-[587px] sm:h-[509px] md:h-[423px] lg:col-span-2 lg:h-[377px] xl:h-[358px] 2xl:h-[268px]" />}>
            <LookPart />
          </Suspense>
        }
      />
    </>
  );
}

/** An empty box the size of what is coming; it shimmers while it waits (globals.css, "Opening a page"). */
function LoadingBox({ className }: { className?: string }) {
  return <div aria-busy="true" className={cn("rp-card rounded-[var(--fp-r-card)] border border-hairline bg-paper", className)} />;
}

function BannerLoading() {
  return (
    <div className="grid gap-4 lg:col-span-2" aria-busy="true">
      <div className="h-[490px] rounded-[14px] bg-paper lg:h-[422px] xl:h-[259px]" />
      <div className="h-[127px] rounded-[14px] bg-paper xl:h-[84px]" />
    </div>
  );
}

async function FirstTimeNote({ subject }: { subject: SubjectSlug }) {
  const data = await getDashboard(subject);
  return data.firstTime ? <FirstTime /> : null;
}

function FirstTime() {
  return (
    <p className="-mt-3 mb-6 max-w-2xl text-[15px] leading-relaxed text-ink-soft">
      Start with a full test or a short topic set. Your score, accuracy and mistakes will show up here as you go.
    </p>
  );
}

async function BannerPart({ subject }: { subject: SubjectSlug }) {
  const [data, look, user, banner] = await Promise.all([getDashboard(subject), getLook(), getCurrentUser(), getBanner(subject)]);
  return (
    <ProfileBanner
      subjectLabel={SUBJECTS[subject].label}
      name={user.name}
      initials={user.initials}
      avatarUrl={look.avatarUrl}
      banner={banner}
      score={data.score}
      bio={<BioEditor initial={banner.bio} />}
      profileHref={`/${subject}/profile`}
    />
  );
}

async function RankingPart({ subject }: { subject: SubjectSlug }) {
  return <RankingCard board={await getLeaderboard(subject)} subject={subject} />;
}

/** A new line on every load, so it is picked when the page is asked for, never when the site is built. */
async function RoastPart() {
  await connection();
  return <RoastCard first={pickRoast()} />;
}

async function LookPart() {
  const look = await getLook();
  return <LookCard>{<ColorSettings initial={look.colors} compact />}</LookCard>;
}

function LookCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="lg:col-span-2">
      <h2 className="text-[17px] font-bold">Your look</h2>
      {children}
    </Card>
  );
}

function DashboardGrid({ top, ranking, roast, design }: { top: React.ReactNode; ranking: React.ReactNode; roast: React.ReactNode; design: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.7fr_1fr]">
      {top}
      {ranking}
      {roast}
      {design}
    </div>
  );
}

/** The whole dashboard from ready-made pieces: the local previews (/dev/dashboard) use it. */
export function DashboardView({
  data,
  roast,
  top,
  ranking,
  design,
}: {
  subject: SubjectSlug;
  data: DashboardData;
  roast: string;
  top?: React.ReactNode;
  /** The leaderboard (owner request 27 Nov 2026: it took the place of "Continue where you left off"). */
  ranking?: React.ReactNode;
  design?: React.ReactNode;
}) {
  return (
    <>
      {data.firstTime ? <FirstTime /> : null}
      <DashboardGrid
        top={top ?? (data.score ? <ScoreCard score={data.score} className="lg:col-span-2" /> : null)}
        ranking={ranking}
        roast={<RoastCard first={roast} className={ranking ? undefined : "lg:col-span-2"} />}
        design={design ? <LookCard>{design}</LookCard> : null}
      />
    </>
  );
}

const at = (score: number) => `${((Math.min(Math.max(score, SCALE_MIN), SCALE_MAX) - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100}%`;

/** The one rich moment: the latest score on the 200 to 800 section scale, next to where the student started. */
function ScoreCard({ score, className }: { score: NonNullable<DashboardData["score"]>; className?: string }) {
  const change = score.changeSinceFirst;
  const ticks = Array.from({ length: (SCALE_MAX - SCALE_MIN) / 100 + 1 }, (_, i) => SCALE_MIN + i * 100);
  return (
    <Card className={className}>
      <p className="text-[14px] font-medium text-ink-soft">Latest {score.estimated ? "estimated " : ""}score</p>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="text-[56px] font-bold leading-none tracking-[-0.02em] tabular-nums">{score.value}</p>
        <p className="text-[15px] font-semibold text-pine tabular-nums">
          {change === null ? "Your first full test" : `${change >= 0 ? "+" : "−"}${Math.abs(change)} vs your first test`}
        </p>
      </div>

      <div className="mt-7" role="img" aria-label={`${score.value} on a scale from ${SCALE_MIN} to ${SCALE_MAX}${score.first !== null ? `, up from ${score.first}` : ""}`}>
        <div className="relative h-2.5 rounded-[5px] bg-mist ring-1 ring-hairline ring-inset">
          <div className="absolute inset-y-0 left-0 rounded-[5px] bg-pine" style={{ width: at(score.value) }} />
          {score.first !== null ? (
            <span className="absolute -top-1.5 h-[22px] w-0.5 -translate-x-1/2 rounded-[1px] bg-graphite/70" style={{ left: at(score.first) }} />
          ) : null}
          <span className="absolute -top-1.5 h-[22px] w-0.5 -translate-x-1/2 rounded-[1px] bg-ink" style={{ left: at(score.value) }} />
        </div>
        <div className="mt-2.5 flex justify-between text-[12px] text-graphite tabular-nums">
          {ticks.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-ink-soft tabular-nums">
        <span className="flex items-center gap-1.5">
          <i className="inline-block h-0.5 w-2.5 bg-ink" aria-hidden="true" />
          {score.latest}: {score.value}
        </span>
        {score.first !== null ? (
          <span className="flex items-center gap-1.5">
            <i className="inline-block h-0.5 w-2.5 bg-graphite/70" aria-hidden="true" />
            First test: {score.first}
          </span>
        ) : null}
      </div>
      {score.estimated ? <p className="mt-4 text-[13px] text-graphite">Estimated from your answers, not an official score</p> : null}
    </Card>
  );
}
