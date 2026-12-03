import "server-only";
import type { SubjectSlug } from "@/core/config/subjects";
import { createDbClient } from "@/core/db/server";
import { parseMistakes, type Mistake } from "./schema";

/** How many questions each subject has waiting in Mistakes (the badge on the tab). */
export async function getMistakeCounts(): Promise<Record<SubjectSlug, number>> {
  const supabase = await createDbClient();
  // Counted in the database (migration 0040): student pages never read the questions table themselves.
  const { data } = await supabase.rpc("get_my_mistake_counts");
  const raw = (data && typeof data === "object" && !Array.isArray(data) ? data : {}) as Record<string, unknown>;
  const count = (v: unknown) => (typeof v === "number" && v > 0 ? v : 0);
  return { english: count(raw.english), math: count(raw.math) };
}

export async function getMistakes(subject: SubjectSlug): Promise<Mistake[]> {
  const supabase = await createDbClient();
  const { data, error } = await supabase.rpc("get_mistakes", { p_subject: subject });
  if (error) throw new Error(`Could not load your mistakes: ${error.message}`);
  return parseMistakes(data);
}
