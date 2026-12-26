import type { Day } from './types.ts';

/** A day lasts until 4 in the morning, so closing it at 00:30 still counts for it. */
export const DAY_STARTS = 4;
const MS = 86_400_000;

const num = (d: Day) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / MS;
const day = (n: number): Day => new Date(n * MS).toISOString().slice(0, 10);

export function dayOf(now: Date): Day {
  const n = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / MS;
  return day(now.getHours() < DAY_STARTS ? n - 1 : n);
}

export function isDay(x: unknown): x is Day {
  return typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(num(x)) && day(num(x)) === x;
}

export const addDays = (d: Day, n: number): Day => day(num(d) + n);
export const daysBetween = (from: Day, to: Day): number => num(to) - num(from);
/** 0 is Monday. 1 January 1970 was a Thursday. */
export const weekday = (d: Day): number => (((num(d) + 3) % 7) + 7) % 7;
export const monday = (d: Day): Day => addDays(d, -weekday(d));

/** Week inside the year of the day. The days before the first full week belong to week 1. */
export function week(d: Day): { number: number; of: number } {
  const year = +d.slice(0, 4);
  // The first week is the one with 4 January, the last one holds 28 December.
  const first = num(monday(`${year}-01-04`));
  const of = (num(monday(`${year}-12-28`)) - first) / 7 + 1;
  const n = Math.floor((num(d) - first) / 7) + 1;
  return { number: Math.min(Math.max(n, 1), of), of };
}

/** A stage closer than this says nothing yet: on 26 December the first one is March. */
export const SOON = 14;

/** Ends of quarters after one day and up to another. */
export function quarterEnds(after: Day, until: Day): Day[] {
  const out: Day[] = [];
  for (let y = +after.slice(0, 4); y <= +until.slice(0, 4); y++)
    for (const q of ['03-31', '06-30', '09-30', '12-31']) if (`${y}-${q}` > after && `${y}-${q}` <= until) out.push(`${y}-${q}`);
  return out;
}
