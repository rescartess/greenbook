import "server-only";
import { isFeatureEnabled } from "@/core/config/features";
import { ESTIMATED_SCORES, SUBJECTS, type SubjectSlug } from "@/core/config/subjects";
import { createDbClient } from "@/core/db/server";
import { avatarUrl, wornFrom, type Worn } from "@/core/shell";

export type DashboardData = {
  resume: { title: string; detail: string; progress: number; done: number; total: number; href: string } | null;
  score: {
    value: number;
    /** The first full test's score, when there is more than one. */
    first: number | null;
    changeSinceFirst: number | null;
    trend: number[];
    /** Which test and when, e.g. "Practice test 1, November 26". */
    latest: string;
    estimated: boolean;
    detail: string;
  } | null;
  domains: { name: string; accuracy: number | null; answered: number }[];
  next: { title: string; detail: string; href: string; primary?: boolean }[];
  mistakeCount: number;
};

const dateText = (iso: string) => new Intl.DateTimeFormat("en-US", { day: "numeric", month: "long" }).format(new Date(iso));

/** Everything the dashboard shows for one subject, from the student's own activity. */
export async function getDashboard(subject: SubjectSlug): Promise<DashboardData> {
  const supabase = await createDbClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  const empty: DashboardData = {
    resume: null,
    score: null,
    domains: SUBJECTS[subject].domains.map((name) => ({ name, accuracy: null, answered: 0 })),
    next: [],
    mistakeCount: 0,
  };
  if (!userId) return empty;

  const [attemptsRes, answersRes, mistakesRes, fullTestsRes, monthlyRes] = await Promise.all([
    supabase
      .from("attempts")
      .select("id, mode, status, scaled_score, raw_correct, started_at, finished_at, question_sets(title), attempt_modules(question_ids, submitted_at, started_at, paused_remaining_sec, modules(module_number), responses(answer, is_correct))")
      .eq("user_id", userId)
      .eq("subject", subject)
      .order("started_at", { ascending: true }),
    // Both counted in the database (migration 0040): student pages never read the questions table themselves.
    supabase.rpc("get_my_area_accuracy", { p_subject: subject }),
    supabase.rpc("get_my_mistake_counts"),
    supabase.from("question_sets").select("id, title").eq("kind", "full_test").eq("subject", subject).eq("published", true).order("created_at"),
    supabase.from("question_sets").select("id, title, month").eq("kind", "monthly").eq("subject", subject).eq("published", true).order("month", { ascending: false }).limit(1),
  ]);

  const attempts = attemptsRes.data ?? [];

  // Continue where you left off: the most recent unfinished test or practice.
  const open = [...attempts].reverse().find((a) => a.status === "in_progress");
  let resume: DashboardData["resume"] = null;
  if (open) {
    const running = [...open.attempt_modules].sort((a, b) => a.started_at.localeCompare(b.started_at)).find((m) => !m.submitted_at) ?? open.attempt_modules[0];
    const total = running?.question_ids.length ?? 0;
    const answered = running ? running.responses.filter((r) => (open.mode === "practice" ? r.is_correct !== null : r.answer)).length : 0;
    const title = open.question_sets?.title ?? "Your test";
    resume =
      open.mode === "practice"
        ? { title, detail: `${answered} of ${total} checked`, progress: total ? answered / total : 0, done: answered, total, href: `/practice/${open.id}` }
        : {
            title: `${title}, module ${running?.modules?.module_number ?? 1}`,
            detail:
              running?.paused_remaining_sec != null
                ? `${answered} of ${total} answered. Paused with ${Math.max(1, Math.round(running.paused_remaining_sec / 60))} minutes left.`
                : `${answered} of ${total} answered. The timer is still running.`,
            progress: total ? answered / total : 0,
            done: answered,
            total,
            href: `/test/${open.id}`,
          };
  }

  // Latest estimated score and its trend.
  const scored = attempts.filter((a) => a.mode === "timed" && a.status === "completed" && a.scaled_score !== null);
  let score: DashboardData["score"] = null;
  if (scored.length) {
    const last = scored[scored.length - 1];
    score = {
      value: last.scaled_score!,
      first: scored.length > 1 ? scored[0].scaled_score! : null,
      latest: `${last.question_sets?.title ?? "Full test"}${last.finished_at ? `, ${dateText(last.finished_at)}` : ""}`,
      estimated: ESTIMATED_SCORES,
      changeSinceFirst: scored.length > 1 ? last.scaled_score! - scored[0].scaled_score! : null,
      trend: scored.slice(-8).map((a) => a.scaled_score!),
      detail: `${last.question_sets?.title ?? "Full test"}, ${last.finished_at ? dateText(last.finished_at) : ""}.${ESTIMATED_SCORES ? " Estimated, not an official score." : ""}`,
    };
  }

  // Accuracy by area from every checked answer.
  const tally = new Map<string, { right: number; total: number }>();
  for (const r of (Array.isArray(answersRes.data) ? answersRes.data : []) as { area?: unknown; right?: unknown; total?: unknown }[]) {
    if (typeof r?.area === "string" && typeof r.right === "number" && typeof r.total === "number") tally.set(r.area, { right: r.right, total: r.total });
  }
  const domains = SUBJECTS[subject].domains.map((name) => {
    const t = tally.get(name);
    return { name, answered: t?.total ?? 0, accuracy: t && t.total ? Math.round((t.right / t.total) * 100) : null };
  });

  const waiting = (mistakesRes.data as Record<string, unknown> | null)?.[subject];
  const mistakeCount = typeof waiting === "number" ? waiting : 0;

  // What to do next.
  const next: DashboardData["next"] = [];
  const takenSets = new Set(attempts.filter((a) => a.mode === "timed").map((a) => a.question_sets?.title));
  const untaken = (fullTestsRes.data ?? []).find((t) => !takenSets.has(t.title));
  if (untaken && !open) next.push({ title: untaken.title, detail: "A full timed section with a score", href: `/${subject}/full-tests`, primary: true });
  const measured = domains.filter((d) => d.accuracy !== null && d.answered >= 5);
  if (measured.length) {
    const weakest = measured.reduce((a, b) => (b.accuracy! < a.accuracy! ? b : a));
    next.push({ title: `Practice ${weakest.name}`, detail: `Your weakest area right now, ${weakest.accuracy}% correct`, href: `/${subject}/topics`, primary: next.length === 0 });
  }
  if (mistakeCount) next.push({ title: "Review mistakes", detail: `${mistakeCount} question${mistakeCount === 1 ? "" : "s"} waiting`, href: `/${subject}/mistakes` });
  const monthly = monthlyRes.data?.[0];
  if (monthly && isFeatureEnabled("monthly")) next.push({ title: monthly.title, detail: "The latest monthly questions", href: `/${subject}/monthly` });
  if (next.length === 0) next.push({ title: "Practice by topic", detail: "Untimed sets for one skill at a time", href: `/${subject}/topics`, primary: true });

  return { resume, score, domains, next, mistakeCount };
}

export type Banner = {
  joined: string | null;
  bio: string | null;
  /** Questions answered correctly in this subject, each counted once: the ranking (migration 0027). */
  correct: number;
  seconds: number;
  answered: number;
  bestScore: number | null;
  rank: number;
  students: number;
  /** The site's owner: an Owner tag goes next to the name (migration 0043). */
  owner?: boolean;
  /** What this person wears from the shop: frame, name tag, background (migration 0043). */
  worn?: Worn;
};

/** The numbers for the profile banner at the top of the dashboard (migration 0021). */
export async function getBanner(subject: SubjectSlug): Promise<Banner> {
  const empty: Banner = { joined: null, bio: null, correct: 0, seconds: 0, answered: 0, bestScore: null, rank: 1, students: 1 };
  const supabase = await createDbClient();
  const { data, error } = await supabase.rpc("get_my_banner", { p_subject: subject });
  if (error || !data || typeof data !== "object" || Array.isArray(data)) return empty;
  const d = data as Record<string, unknown>;
  const num = (v: unknown, f: number) => (typeof v === "number" && Number.isFinite(v) ? v : f);
  return {
    joined: typeof d.joined === "string" ? d.joined : null,
    bio: typeof d.bio === "string" ? d.bio : null,
    correct: num(d.correct, 0),
    seconds: num(d.seconds, 0),
    answered: num(d.answered, 0),
    bestScore: typeof d.bestScore === "number" ? d.bestScore : null,
    rank: num(d.rank, 1),
    students: Math.max(1, num(d.students, 1)),
    owner: d.owner === true,
    worn: wornFrom(d),
  };
}

export type RankRow = {
  id: string;
  rank: number;
  name: string;
  avatarUrl: string | null;
  /** Questions answered correctly in this subject (the ranking). */
  correct: number;
  seconds: number;
  answered: number;
  bestScore: number | null;
  me: boolean;
  owner?: boolean;
  worn?: Worn;
};

export type Leaderboard = { students: number; rows: RankRow[] };

const num = (v: unknown, f = 0) => (typeof v === "number" && Number.isFinite(v) ? v : f);
const str = (v: unknown, f = "") => (typeof v === "string" ? v : f);

/** Everyone, ranked by questions answered correctly in the subject, plus the student's own row (migration 0027). */
export async function getLeaderboard(subject: SubjectSlug): Promise<Leaderboard> {
  const supabase = await createDbClient();
  const { data, error } = await supabase.rpc("list_leaderboard", { p_subject: subject, p_limit: 50 });
  if (error || !data || typeof data !== "object" || Array.isArray(data)) return { students: 0, rows: [] };
  const d = data as { students?: unknown; rows?: unknown };
  const rows = Array.isArray(d.rows) ? d.rows : [];
  return {
    students: num(d.students),
    rows: rows.map((r) => {
      const x = (r ?? {}) as Record<string, unknown>;
      return {
        id: str(x.id),
        rank: num(x.rank, 1),
        name: str(x.name, "Student"),
        avatarUrl: avatarUrl(typeof x.avatar === "string" ? x.avatar : null),
        correct: num(x.correct),
        seconds: num(x.seconds),
        answered: num(x.answered),
        bestScore: typeof x.bestScore === "number" ? x.bestScore : null,
        me: x.me === true,
        owner: x.owner === true,
        worn: wornFrom(x),
      };
    }),
  };
}

export type StudentProfile = Banner & { id: string; name: string; avatarUrl: string | null; me: boolean };

/** Another student's public profile, or null when there is no such student (migration 0025). */
export async function getStudentProfile(id: string, subject: SubjectSlug): Promise<StudentProfile | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createDbClient();
  const { data, error } = await supabase.rpc("get_student_profile", { p_user: id, p_subject: subject });
  if (error || !data || typeof data !== "object" || Array.isArray(data)) return null;
  const x = data as Record<string, unknown>;
  return {
    id: str(x.id),
    name: str(x.name, "Student"),
    avatarUrl: avatarUrl(typeof x.avatar === "string" ? x.avatar : null),
    me: x.me === true,
    joined: typeof x.joined === "string" ? x.joined : null,
    bio: typeof x.bio === "string" ? x.bio : null,
    correct: num(x.correct),
    seconds: num(x.seconds),
    answered: num(x.answered),
    bestScore: typeof x.bestScore === "number" ? x.bestScore : null,
    rank: num(x.rank, 1),
    students: Math.max(1, num(x.students, 1)),
    owner: x.owner === true,
    worn: wornFrom(x),
  };
}
