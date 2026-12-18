// Dates are "YYYY-MM-DD" strings in UTC. Working days are Monday to Friday.

const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(s: string, n: number): string {
  const d = toDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}

export function isWorkingDay(s: string): boolean {
  const day = toDate(s).getUTCDay();
  return day !== 0 && day !== 6;
}

export function nextWorkingDay(s: string): string {
  let d = addDays(s, 1);
  while (!isWorkingDay(d)) d = addDays(d, 1);
  return d;
}

export function addWorkingDays(s: string, n: number): string {
  let d = s;
  for (let i = 0; i < n; i++) d = nextWorkingDay(d);
  return d;
}

/** Working days after `from`, up to and including `to`. */
export function workingDaysBetween(from: string, to: string): number {
  let n = 0;
  for (let d = from; d < to; ) {
    d = addDays(d, 1);
    if (isWorkingDay(d)) n++;
  }
  return n;
}

/** Working days from `today` (included) up to the day before `due`. */
export function workingDaysLeft(today: string, due: string): number {
  let n = 0;
  for (let d = today; d < due; d = addDays(d, 1)) if (isWorkingDay(d)) n++;
  return n;
}

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" });

/** "14 Dec 2026" */
export const formatDate = (s: string) => dateFmt.format(toDate(s));
/** "Fri 11 Dec 2026" */
export const formatDay = (s: string) => `${dayFmt.format(toDate(s))} ${formatDate(s)}`;
