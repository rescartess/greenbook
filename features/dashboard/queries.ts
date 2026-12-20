import "server-only";
import { cache } from "react";
import { ESTIMATED_SCORES, SUBJECTS, type SubjectSlug } from "@/core/config/subjects";
import { createDbClient } from "@/core/db/server";
import { avatarUrl, wornFrom, type Worn } from "@/core/shell";

export type DashboardScore = {
  value: number;
  /** The first full test's score, when there is more than one. */
  first: number | null;
  changeSinceFirst: number | null;
  /** Which test and when, e.g. "Practice test 1, November 26". */
  latest: string;
  estimated: boolean;
};

export type DashboardData = {
  /** The latest full test's score, or null before the first one. */
  score: DashboardScore | null;
  /** Nothing started, nothing scored, nothing checked yet: the dashboard says how to begin. */
  firstTime: boolean;
};

const dateText = (iso: string) => new Intl.DateTimeFormat("en-US", { day: "numeric", month: "long" }).format(new Date(iso));

/**
 * The student's latest score in a subject, and whether they are new here. Light on purpose (21 Dec 2026): it reads
 * one short row per test or practice. Until then it also fetched every answer the student ever gave, for cards the
 * dashboard no longer shows. Shared by the parts of the page that need it (asked once per page).
 */
export const getDashboard = cache(async (subject: SubjectSlug): Promise<DashboardData> => {
  const supabase = await createDbClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return { score: null, firstTime: true };

  const { data } = await supabase
    .from("attempts")
    .select("mode, status, scaled_score, finished_at, question_sets(title)")
    .eq("user_id", userId)
    .eq("subject", subject)
    .order("started_at", { ascending: true });
  const attempts = data ?? [];

  const scored = attempts.filter((a) => a.mode === "timed" && a.status === "completed" && a.scaled_score !== null);
  let score: DashboardScore | null = null;
  if (scored.length) {
    const last = scored[scored.length - 1];
    score = {
      value: last.scaled_score!,
      first: scored.length > 1 ? scored[0].scaled_score! : null,
      latest: `${last.question_sets?.title ?? "Full test"}${last.finished_at ? `, ${dateText(last.finished_at)}` : ""}`,
      estimated: ESTIMATED_SCORES,
      changeSinceFirst: scored.length > 1 ? last.scaled_score! - scored[0].scaled_score! : null,
    };
  }

  // New here = nothing running, nothing scored and no checked answer. Answers are only asked about in the rare
  // case that the first two can't tell (counted in the database, migration 0040: student pages never read the
  // questions table themselves).
  let firstTime = !score && !attempts.some((a) => a.status === "in_progress");
  if (firstTime && attempts.length) {
    const { data: areas } = await supabase.rpc("get_my_area_accuracy", { p_subject: subject });
    const known = new Set<string>(SUBJECTS[subject].domains);
    firstTime = !(Array.isArray(areas) ? (areas as { area?: unknown; total?: unknown }[]) : []).some(
      (r) => typeof r?.area === "string" && known.has(r.area) && typeof r.total === "number" && r.total > 0,
    );
  }
  return { score, firstTime };
});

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
