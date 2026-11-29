/**
 * Cleans what a student types into a Math typed-answer box: digits, one kind of decimal point,
 * "/" for fractions and "-" for negatives. Nothing else gets in.
 *
 * Phones and keyboards set to Russian or Uzbek type "," for the decimal point and "−" (a real minus
 * sign) for negatives; both used to be thrown away, turning 1,5 into 15 (found 30 Nov 2026).
 * They are now read as "." and "-".
 */
export function cleanTypedAnswer(raw: string): string {
  return raw
    .replace(/[,٫]/g, ".")
    .replace(/[−–—]/g, "-")
    .replace(/[÷∕⁄]/g, "/")
    .replace(/[^0-9./-]/g, "");
}

/**
 * Keyboard settings for the typed-answer box. A plain text keyboard on purpose: the "decimal"
 * number pad on iPhones has no "/" and no "-", so fractions and negative answers couldn't be typed.
 */
export const TYPED_ANSWER_INPUT = {
  inputMode: "text",
  autoComplete: "off",
  autoCapitalize: "off",
  autoCorrect: "off",
  spellCheck: false,
  enterKeyHint: "done",
  maxLength: 6,
} as const;
