/**
 * Feature switches and the side-tab order.
 *
 * - Add a feature: add one line here, one folder in features/, one page in app/.
 * - Hide a feature (unfinished or broken): set `enabled: false`. Its tab
 *   disappears and its page shows "not found", without touching any code.
 */

export type FeatureKey =
  | "dashboard"
  | "full-tests"
  | "topics"
  | "monthly"
  | "results"
  | "mistakes"
  | "shop"
  | "greencat";

export type IconName =
  | "dashboard"
  | "tests"
  | "topics"
  | "calendar"
  | "results"
  | "bookmark"
  | "shop"
  | "cat";

export type FeatureEntry = {
  key: FeatureKey;
  label: string;
  /** One short word for the phone tab bar. */
  shortLabel: string;
  /** Path after /{subject}/ */
  path: string;
  icon: IconName;
  /** QuantumTest sticker shown next to the tab name and on the page title. */
  emoji: string;
  enabled: boolean;
  /** Drawn in Greencat's green so it stands out from the study tabs (owner request 5 Dec 2026). */
  standout?: boolean;
};

export const FEATURES: readonly FeatureEntry[] = [
  { key: "dashboard", label: "Dashboard", shortLabel: "Home", path: "dashboard", icon: "dashboard", emoji: "🍓", enabled: true },
  { key: "full-tests", label: "Full tests", shortLabel: "Tests", path: "full-tests", icon: "tests", emoji: "📝", enabled: true },
  { key: "topics", label: "Topics", shortLabel: "Topics", path: "topics", icon: "topics", emoji: "📚", enabled: true },
  { key: "monthly", label: "By month", shortLabel: "Months", path: "monthly", icon: "calendar", emoji: "📅", enabled: false },
  { key: "results", label: "Results", shortLabel: "Results", path: "results", icon: "results", emoji: "🏆", enabled: true },
  { key: "mistakes", label: "Mistakes", shortLabel: "Mistakes", path: "mistakes", icon: "bookmark", emoji: "🧺", enabled: true },
  { key: "shop", label: "Shop", shortLabel: "Shop", path: "shop", icon: "shop", emoji: "🛍️", enabled: true },
  { key: "greencat", label: "Greencat", shortLabel: "Greencat", path: "greencat", icon: "cat", emoji: "🐱", enabled: true, standout: true },
];

export function isFeatureEnabled(key: FeatureKey): boolean {
  return FEATURES.some((f) => f.key === key && f.enabled);
}

export const ENABLED_FEATURES = FEATURES.filter((f) => f.enabled);
