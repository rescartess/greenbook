// Plain words for Admin › Flagged (migration 0039). No database here, so it can be tested.

export type FlagRule = "opened_day" | "opened_week" | "rapid_starts" | "blank_finishes";
export type FlagReason = { rule: FlagRule; amount: number; firstAt: string; lastAt: string };

/**
 * What gets an account flagged, in the admin's words.
 * The numbers live in the database (`private.review_account`, migration 0039); change them there and here together.
 */
export const FLAG_RULES: readonly { rule: FlagRule; text: string }[] = [
  { rule: "opened_day", text: "Uses the whole daily limit: 400 questions opened in 24 hours (a usual student opens about 50)" },
  { rule: "opened_week", text: "Opens 1,500 or more questions in 7 days" },
  { rule: "rapid_starts", text: "Starts 12 or more tests or practices in one hour" },
  { rule: "blank_finishes", text: "Finishes without answering to see the answers: 3 times in 24 hours, or 200 questions that way" },
];

const count = (n: number) => n.toLocaleString("en-US");

/** One reason as a sentence: "Opened 1,227 questions in 24 hours". */
export function reasonText(reason: Pick<FlagReason, "rule" | "amount">): string {
  const n = count(reason.amount);
  switch (reason.rule) {
    case "opened_day":
      return `Opened ${n} questions in 24 hours`;
    case "opened_week":
      return `Opened ${n} questions in 7 days`;
    case "rapid_starts":
      return `Started ${n} tests or practices in one hour`;
    case "blank_finishes":
      return `Finished without answering and saw the answers to ${n} questions`;
  }
}

/** "1 account flagged" / "3 accounts flagged". */
export function flaggedLabel(n: number): string {
  return `${count(n)} ${n === 1 ? "account" : "accounts"} flagged`;
}

/** "Opened 1,227, answered 110". */
export function activityText(opened: number, answered: number): string {
  return `Opened ${count(opened)}, answered ${count(answered)}`;
}
