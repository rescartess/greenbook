import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BtnLink, Card } from "@/core/shell";
import { requireAdmin } from "@/features/auth";
import { FLAG_RULES, activityText, reasonText } from "../flag-format";
import { listBans } from "../bans";
import { listFlags, type FlaggedAccount } from "../flags";
import { SIGN_IN_LABEL, agoLabel, dateLabel, dateTimeLabel } from "../student-format";
import { AdminShell, AdminTitle, LoadingBlock } from "./AdminShell";
import { BanButton } from "./BanButton";
import { CheckFlagsButton } from "./CheckFlagsButton";
import { BansOffNote, StudentAvatar, Tag } from "./StudentAvatar";

const SUBTITLE = "Accounts that open far more questions than a student who is studying. A flag blocks nobody: look, then mark as checked, or ban.";

/** /admin/flags: accounts that may be copying questions (migration 0039). */
export function FlagsPage() {
  return (
    <>
      <AdminTitle title="Flagged" subtitle={SUBTITLE} />
      <Suspense fallback={<LoadingBlock height={320} />}>
        <Flags />
      </Suspense>
    </>
  );
}

async function Flags() {
  await requireAdmin();
  const [{ rows }, bans] = await Promise.all([listFlags(), listBans()]);
  return (
    <>
      {bans.active ? null : <BansOffNote />}
      <FlagsView rows={rows} banned={bans.banned} />
    </>
  );
}

function FlagsView({ rows, banned }: { rows: FlaggedAccount[]; banned: Record<string, string> }) {
  const waiting = rows.filter((r) => r.open);
  const checked = rows.filter((r) => !r.open);
  return (
    <>
      {waiting.length === 0 ? (
        <Card>
          <p className="text-[17px] font-bold">No one is flagged</p>
          <p className="mt-1.5 text-[15px] text-ink-soft">When an account does one of the things below, it shows up here and a red number appears in the menu.</p>
        </Card>
      ) : (
        <ul className="space-y-3">
          {waiting.map((r) => (
            <li key={r.userId}>
              <Waiting row={r} banned={r.userId in banned} />
            </li>
          ))}
        </ul>
      )}

      <section className="mt-10">
        <h2 className="text-[17px] font-bold">What gets an account flagged</h2>
        <ul className="mt-3 space-y-1.5 text-[15px] text-ink-soft">
          {FLAG_RULES.map((r) => (
            <li key={r.rule} className="flex gap-2.5">
              <span aria-hidden className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-graphite" />
              {r.text}
            </li>
          ))}
        </ul>
        <p className="mt-3 max-w-[70ch] text-[14px] text-graphite">
          “Opened” counts every question in a test or practice the student started, answered or not. A flag is a reason to look, not proof: a student who
          studies all day can land here too. The limits (250 questions in a practice, 400 a day, 15 starts an hour) work on their own.
        </p>
      </section>

      {checked.length > 0 ? (
        <section className="mt-10">
          <h2 className="text-[17px] font-bold">Checked earlier</h2>
          <ul className="mt-3 divide-y divide-hairline overflow-hidden rounded-[var(--fp-r-card)] border border-hairline bg-paper">
            {checked.map((r) => (
              <li key={`${r.userId}-${r.checkedAt}`} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                <Link href={`/admin/students/${r.userId}`} className="flex min-w-0 items-center gap-3 sm:w-[280px] sm:shrink-0">
                  <StudentAvatar url={r.avatarUrl} name={r.name} size={32} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[14px] font-semibold">{r.name}</span>
                      {r.userId in banned ? <Tag alert>Banned</Tag> : null}
                    </span>
                    <span className="block truncate text-[13px] text-graphite">{r.email}</span>
                  </span>
                </Link>
                <span className="min-w-0 flex-1 text-[14px] text-ink-soft">{r.reasons.map(reasonText).join(". ")}</span>
                <span className="shrink-0 text-[13px] text-graphite">Checked {r.checkedAt ? dateTimeLabel(r.checkedAt) : ""}</span>
                <BanButton studentId={r.userId} banned={r.userId in banned} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

/** One account waiting for the admin: who, why, and the last day and week in numbers. */
function Waiting({ row: r, banned }: { row: FlaggedAccount; banned: boolean }) {
  return (
    <Card>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <Link href={`/admin/students/${r.userId}`} className="flex min-w-0 items-center gap-3" aria-label={`Open ${r.name}`}>
          <StudentAvatar url={r.avatarUrl} name={r.name} size={44} />
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <span className="truncate text-[16px] font-bold">{r.name}</span>
              {banned ? <Tag alert>Banned</Tag> : null}
              <Tag>{SIGN_IN_LABEL[r.via]}</Tag>
            </span>
            <span className="block truncate text-[14px] text-graphite">
              {r.email} · joined {dateLabel(r.joined)}
            </span>
          </span>
        </Link>
        <div className="flex shrink-0 flex-wrap items-start gap-2">
          <BtnLink href={`/admin/students/${r.userId}`} tone="quiet">
            Open student
          </BtnLink>
          <CheckFlagsButton studentId={r.userId} />
          <BanButton studentId={r.userId} banned={banned} />
        </div>
      </div>

      <ul className="mt-4 space-y-2">
        {r.reasons.map((reason) => (
          <li key={reason.rule} className="flex gap-2.5">
            <span aria-hidden className="mt-[7px] h-2.5 w-2.5 shrink-0 rounded-full bg-flag" />
            <span>
              <span className="block text-[15px] font-semibold">{reasonText(reason)}</span>
              <span className="block text-[13px] text-graphite">
                First seen {dateTimeLabel(reason.firstAt)}, last {agoLabel(reason.lastAt)}
              </span>
            </span>
          </li>
        ))}
      </ul>

      <dl className="mt-4 grid gap-2 border-t border-hairline pt-4 text-[14px] sm:grid-cols-2">
        <div>
          <dt className="text-[13px] font-semibold text-graphite">Last 24 hours</dt>
          <dd className="tabular-nums">{activityText(r.openedDay, r.answeredDay)}</dd>
        </div>
        <div>
          <dt className="text-[13px] font-semibold text-graphite">Last 7 days</dt>
          <dd className="tabular-nums">{activityText(r.openedWeek, r.answeredWeek)}</dd>
        </div>
      </dl>
    </Card>
  );
}

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

/** Local-only preview with made-up accounts (/dev/pages/flags). Hidden in production. */
export async function FlagsPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  await connection(); // the made-up times count back from now
  const base = { avatarUrl: null, via: "google" as const, checkedAt: null, open: true };
  const rows: FlaggedAccount[] = [
    {
      ...base,
      userId: "00000000-0000-4000-8000-000000000001",
      name: "Sample Account One",
      email: "sample.one@example.com",
      joined: ago(30),
      firstAt: ago(5),
      lastAt: ago(0.4),
      reasons: [
        { rule: "opened_day", amount: 2840, firstAt: ago(5), lastAt: ago(0.4) },
        { rule: "rapid_starts", amount: 14, firstAt: ago(4), lastAt: ago(3.5) },
        { rule: "blank_finishes", amount: 1200, firstAt: ago(3), lastAt: ago(0.4) },
      ],
      openedDay: 2840,
      openedWeek: 2840,
      answeredDay: 0,
      answeredWeek: 0,
    },
    {
      ...base,
      userId: "00000000-0000-4000-8000-000000000002",
      name: "A student with a very long name that should not break the card",
      email: "a.very.long.email.address.for.testing@example.com",
      joined: ago(24 * 9),
      firstAt: ago(20),
      lastAt: ago(20),
      reasons: [{ rule: "opened_day", amount: 637, firstAt: ago(20), lastAt: ago(20) }],
      openedDay: 637,
      openedWeek: 1104,
      answeredDay: 212,
      answeredWeek: 540,
    },
    {
      ...base,
      open: false,
      checkedAt: ago(50),
      userId: "00000000-0000-4000-8000-000000000003",
      name: "Sample Three",
      email: "sample.three@example.com",
      joined: ago(24 * 12),
      firstAt: ago(80),
      lastAt: ago(70),
      reasons: [{ rule: "opened_week", amount: 1615, firstAt: ago(80), lastAt: ago(70) }],
      openedDay: 0,
      openedWeek: 310,
      answeredDay: 0,
      answeredWeek: 190,
    },
  ];
  return (
    <AdminShell previewFlags={2}>
      <AdminTitle title="Flagged" subtitle={SUBTITLE} />
      <FlagsView rows={rows} banned={{ [rows[1]!.userId]: ago(2) }} />
    </AdminShell>
  );
}
