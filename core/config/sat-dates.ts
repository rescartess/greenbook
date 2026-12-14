/** SAT test dates, shown on the home page (reel and countdown). */

/** SAT weekend test dates from College Board (2026-27, then College Board's anticipated 2027-28 dates). Add new ones at the end. */
export const SAT_DATES = [
  "2026-08-22", "2026-09-12", "2026-10-03", "2026-11-07", "2026-12-05",
  "2027-03-06", "2027-05-01", "2027-06-05",
  "2027-08-28", "2027-09-18", "2027-10-09", "2027-11-06", "2027-12-04",
  "2028-03-04", "2028-05-06", "2028-06-03",
] as const;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** A test day at 7:45 a.m. local time (when check-in starts). */
export function satDay(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 7, 45);
}

/** "March 6, 2027". Built from the string so server and browser agree in every time zone. */
export function satDateLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}
