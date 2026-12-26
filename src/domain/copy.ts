import { isDay } from './dates.ts';
import { FORMAT } from './records.ts';
import type { Day, DayRecord, State } from './types.ts';

export interface CopyFile {
  app: 'reach';
  format: number;
  savedAt: string;
  state: State;
}

export const makeCopy = (state: State, now: Date): CopyFile => ({
  app: 'reach',
  format: FORMAT,
  savedAt: now.toISOString(),
  state,
});

export type Problem = 'not-json' | 'not-ours' | 'newer' | 'damaged';
export type Opened = { ok: true; copy: CopyFile } | { ok: false; problem: Problem };

type Check = (x: unknown) => boolean;
const str: Check = (x) => typeof x === 'string';
const bool: Check = (x) => typeof x === 'boolean';
const num: Check = (x) => typeof x === 'number' && Number.isFinite(x);
const day: Check = isDay;
const or =
  (c: Check): Check =>
  (x) =>
    x === null || c(x);
const list =
  (c: Check): Check =>
  (x) =>
    Array.isArray(x) && x.every(c);
const of =
  (...xs: string[]): Check =>
  (x) =>
    xs.includes(x as string);
const shape =
  (fields: Record<string, Check>): Check =>
  (x) =>
    typeof x === 'object' && x !== null && Object.entries(fields).every(([k, c]) => c((x as Record<string, unknown>)[k]));
const unique =
  (c: Check, key: string): Check =>
  (x) =>
    list(c)(x) && new Set((x as Record<string, unknown>[]).map((i) => i[key])).size === (x as unknown[]).length;

const area = of('body', 'business', 'study', 'other');
const value = shape({ text: str, low: or(num), high: or(num) });
const min = or(shape({ name: str, minutes: num }));
const isState = shape({
  settings: shape({ format: num, start: day, evening: num, lastCopy: or(day) }),
  goals: unique(
    shape({
      id: str,
      area,
      name: str,
      unit: str,
      start: value,
      finish: value,
      due: day,
      base: shape({ date: day, value }),
      rule: of('line', 'stages', 'average'),
      source: of('results', 'sleep'),
      step: num,
      note: str,
      stages: list(shape({ id: str, due: day, target: value, closed: or(day) })),
      removed: or(day),
    }),
    'id',
  ),
  results: unique(shape({ id: str, goalId: str, date: day, value: num }), 'id'),
  actions: unique(
    shape({
      id: str,
      goalIds: list(str),
      name: str,
      minutes: or(num),
      time: or(str),
      weekdays: list((x) => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 6),
      once: or(day),
      skip: list(day),
      min,
      bed: bool,
      removed: or(day),
    }),
    'id',
  ),
  days: unique(
    shape({
      date: day,
      plan: list(
        shape({ id: str, goalIds: list(str), area: or(area), name: str, minutes: or(num), time: or(str), min, bed: bool }),
      ),
      done: list(str),
      minDone: list(str),
      minimum: bool,
      morning: bool,
      closed: bool,
      sleep: or(num),
      energy: or(num),
      note: str,
    }),
    'date',
  ),
});

/** Checks everything before anything is replaced: a damaged file must not touch the phone. */
export function openCopy(text: string): Opened {
  let x: unknown;
  try {
    x = JSON.parse(text);
  } catch {
    return { ok: false, problem: 'not-json' };
  }
  const c = x as Partial<CopyFile> | null;
  if (typeof c !== 'object' || c === null || c.app !== 'reach' || typeof c.format !== 'number')
    return { ok: false, problem: 'not-ours' };
  if (c.format > FORMAT) return { ok: false, problem: 'newer' };
  if (typeof c.savedAt !== 'string' || Number.isNaN(Date.parse(c.savedAt)) || !isState(c.state))
    return { ok: false, problem: 'damaged' };
  return { ok: true, copy: c as CopyFile };
}

const touched = (d: DayRecord) =>
  d.morning || d.closed || d.done.length > 0 || d.minDone.length > 0 || d.note !== '' || d.sleep !== null;

export interface Summary {
  goals: number;
  /** Days with at least one mark. */
  days: number;
  last: Day | null;
}

export function summary(state: State): Summary {
  const dates = [...state.days.filter(touched).map((d) => d.date), ...state.results.map((r) => r.date)].sort();
  return {
    goals: state.goals.filter((g) => !g.removed).length,
    days: state.days.filter(touched).length,
    last: dates.at(-1) ?? null,
  };
}

/** What the phone has and the copy does not. */
export function lost(now: State, copy: State): { days: number; results: number; goals: number } {
  const days = new Set(copy.days.filter(touched).map((d) => d.date));
  const results = new Set(copy.results.map((r) => r.id));
  const goals = new Set(copy.goals.map((g) => g.id));
  return {
    days: now.days.filter((d) => touched(d) && !days.has(d.date)).length,
    results: now.results.filter((r) => !results.has(r.id)).length,
    goals: now.goals.filter((g) => !goals.has(g.id)).length,
  };
}
