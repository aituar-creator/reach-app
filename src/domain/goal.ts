import { addDays, daysBetween, quarterEnds, SOON } from './dates.ts';
import type { Day, Goal, Result, Rule, Stage, State, Value } from './types.ts';

const LATE_DAYS = 7;
const LINE_GAP = 0.5;
const EPS = 1e-9;

const one = (s: string): number | null => {
  const t = s.trim();
  const time = /^(\d{1,2}):([0-5]\d)$/.exec(t);
  if (time) return +time[1]! + +time[2]! / 60;
  return /^-?\d+([.,]\d+)?$/.test(t) ? parseFloat(t.replace(',', '.')) : null;
};

export function parseValue(raw: string): Value {
  // A phone keyboard gives a hyphen, a range is written with a dash.
  const text = raw.trim().replace(/(?<=\d)\s*[-–—]\s*(?=\d)/g, '–');
  // «73 кг» and «3 книги» are numbers too, «1-я глава» and «книга 1» are not.
  const unit = /^(\d[\d.,:\s–—-]*?)\s+\p{L}+\.?$/u.exec(text);
  if (unit) return { ...parseValue(unit[1]!), text };
  const n = one(text);
  if (n !== null) return { text, low: n, high: n };
  const pair = /^(\d[\d.,:]*)\s*[–—-]\s*(\d[\d.,:]*)$/.exec(text);
  const a = pair && one(pair[1]!);
  const b = pair && one(pair[2]!);
  if (typeof a === 'number' && typeof b === 'number') return { text, low: Math.min(a, b), high: Math.max(a, b) };
  return { text, low: null, high: null };
}

/** The usual rule for a new goal; weight and sleep are the only special ones. */
export function ruleFor(name: string): { rule: Rule; source: Goal['source'] } {
  const word = name.trim().toLowerCase().split(/[\s,.:]+/)[0];
  if (word === 'вес') return { rule: 'line', source: 'results' };
  if (word === 'сон') return { rule: 'average', source: 'sleep' };
  return { rule: 'stages', source: 'results' };
}

/** Up for 60 → 70, down for 80 → 75. */
export function direction(goal: Pick<Goal, 'start' | 'finish'>): 1 | -1 {
  const { start, finish } = goal;
  return start.low !== null && finish.low !== null && finish.high! < start.low ? -1 : 1;
}

/** The edge of a range that is reached first. */
export const edge = (v: Value, dir: 1 | -1): number | null => (dir === 1 ? v.low : v.high);
export const reached = (n: number, target: Value, dir: 1 | -1): boolean => {
  const e = edge(target, dir);
  return e !== null && (n - e) * dir >= -EPS;
};

export function resultsOf(state: Pick<State, 'results'>, goalId: string): Result[] {
  return state.results
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => r.goalId === goalId)
    .sort((a, b) => (a.r.date < b.r.date ? -1 : a.r.date > b.r.date ? 1 : a.i - b.i))
    .map(({ r }) => r);
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Average of the last 7 nights, or of the last three grades. */
export function averageOf(goal: Goal, state: State, today: Day): number | null {
  const xs =
    goal.source === 'sleep'
      ? state.days.filter((d) => d.date > addDays(today, -7) && d.date <= today && d.sleep !== null).map((d) => d.sleep!)
      : resultsOf(state, goal.id).slice(-3).map((r) => r.value);
  return xs.length ? mean(xs) : null;
}

export interface StageView {
  stage: Stage;
  closed: boolean;
  /** Full weeks after the date, 0 while it is not late yet. */
  weeksLate: number;
}

export function stagesOf(goal: Goal, state: Pick<State, 'results'>, today: Day): StageView[] {
  const dir = direction(goal);
  const values = resultsOf(state, goal.id).map((r) => r.value);
  if (goal.start.low !== null) values.push(goal.start.low);
  return [...goal.stages]
    .sort((a, b) => (a.due < b.due ? -1 : 1))
    .map((stage) => {
      const closed = stage.target.low === null ? stage.closed !== null : values.some((v) => reached(v, stage.target, dir));
      const late = daysBetween(stage.due, today);
      return { stage, closed, weeksLate: closed || late < LATE_DAYS ? 0 : Math.floor(late / 7) };
    });
}

/** Where the plan wants the number to be on a day. */
export function planLine(goal: Goal, date: Day): number | null {
  const dir = direction(goal);
  const from = goal.base.value.low;
  const to = edge(goal.finish, dir);
  if (from === null || to === null) return null;
  const points = [{ date: goal.base.date, value: from }];
  for (const s of [...goal.stages].sort((a, b) => (a.due < b.due ? -1 : 1))) {
    const value = edge(s.target, dir);
    if (value !== null && s.due > points.at(-1)!.date) points.push({ date: s.due, value });
  }
  if (goal.due > points.at(-1)!.date) points.push({ date: goal.due, value: to });
  if (date <= points[0]!.date) return from;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    if (date <= b.date) return a.value + ((b.value - a.value) * daysBetween(a.date, date)) / daysBetween(a.date, b.date);
  }
  return points.at(-1)!.value;
}

export type Status =
  | { kind: 'on' }
  | { kind: 'done' }
  /** No judgement: the goal shows only its average or has no number. */
  | { kind: 'none' }
  | { kind: 'behind'; stage: Stage; weeks: number }
  | { kind: 'behind'; gap: number; average: number; plan: number };

function lineStatus(goal: Goal, state: State): Status {
  const dir = direction(goal);
  // One weigh-in a day: the last one. Older ones belong to the plan before the edit.
  const byDay = new Map<Day, number>();
  for (const r of resultsOf(state, goal.id)) if (r.date >= goal.base.date) byDay.set(r.date, r.value);
  const last = [...byDay].slice(-3);
  // Until there are three, one odd number could decide everything.
  if (last.length < 3) return { kind: 'on' };
  const average = mean(last.map(([, v]) => v));
  if (reached(average, goal.finish, dir)) return { kind: 'done' };
  const middle = addDays(last[0]![0], Math.round(mean(last.map(([d]) => daysBetween(last[0]![0], d)))));
  const plan = planLine(goal, middle);
  if (plan === null) return { kind: 'none' };
  const gap = (plan - average) * dir;
  return gap >= LINE_GAP - EPS ? { kind: 'behind', gap, average, plan } : { kind: 'on' };
}

export function statusOf(goal: Goal, state: State, today: Day): Status {
  if (goal.rule === 'average') return { kind: 'none' };
  if (goal.rule === 'line') return lineStatus(goal, state);
  const dir = direction(goal);
  if (resultsOf(state, goal.id).some((r) => reached(r.value, goal.finish, dir))) return { kind: 'done' };
  // The oldest late stage is the one to talk about.
  const late = stagesOf(goal, state, today).find((s) => s.weeksLate > 0);
  if (late) return { kind: 'behind', stage: late.stage, weeks: late.weeksLate };
  if (goal.finish.low === null) {
    // Nothing to measure, so the stages are the whole way.
    const all = stagesOf(goal, state, today);
    return { kind: !all.length ? 'none' : all.every((x) => x.closed) ? 'done' : 'on' };
  }
  const over = daysBetween(goal.due, today);
  if (over >= LATE_DAYS) {
    const finish: Stage = { id: 'finish', due: goal.due, target: goal.finish, closed: null };
    return { kind: 'behind', stage: finish, weeks: Math.floor(over / 7) };
  }
  return { kind: 'on' };
}

/** Dates offered for stages: the quarters that are left and the finish itself, four at most. */
export function stageDates(today: Day, due: Day): Day[] {
  const ends = quarterEnds(addDays(today, SOON), due);
  // The finish is not always the end of a quarter: 1 September gets its own last step.
  if (ends.length && ends.at(-1) !== due) ends.push(due);
  return ends;
}

export const plain = (n: number): Value => ({ text: String(n).replace('.', ','), low: n, high: n });

/** «Разложить поровну»: the way from now to the finish, cut into equal steps. */
export function spread(from: Value, finish: Value, today: Day, due: Day): { due: Day; target: Value }[] {
  if (from.low === null || finish.low === null) return [];
  const to = finish.high! < from.low ? finish.high! : finish.low;
  const ends = stageDates(today, due);
  return ends.map((d, i) => ({
    due: d,
    target: plain(Math.round((from.low! + ((to - from.low!) * (i + 1)) / ends.length) * 10) / 10),
  }));
}

/** One press of plus or minus when a result is entered. The number can also be typed. */
export function stepFor(start: Value, finish: Value, rule: Rule): number {
  if (rule === 'line') return 0.1;
  if (finish.low === null) return 1;
  if (start.low === null) return finish.low < 10 ? 0.5 : 1;
  const way = Math.abs(finish.low - start.low) / 4;
  const steps = [0.1, 0.5, 1, 2.5, 5, 10, 50, 100, 500, 1000];
  return steps.filter((s) => s <= way + EPS).at(-1) ?? 0.1;
}

/** The last number written down, or the start. */
export function currentOf(goal: Goal, state: State, today: Day): Value {
  if (goal.rule === 'average') {
    const n = averageOf(goal, state, today);
    return n === null ? goal.start : plain(Math.round(n * 100) / 100);
  }
  const last = resultsOf(state, goal.id).at(-1);
  return last ? plain(last.value) : goal.start;
}

/** Way out when behind: later stages, or for weight a new line from where things are. */
export function easier(goal: Goal, state: State, today: Day): { goal: Goal; weeks: number } | null {
  const status = statusOf(goal, state, today);
  if (status.kind !== 'behind') return null;
  if ('gap' in status) {
    const value = plain(Math.round(status.average * 10) / 10);
    return { goal: { ...goal, base: { date: today, value } }, weeks: 0 };
  }
  // Two weeks ahead of today, or the stage would be late again at once.
  const weeks = status.weeks + 2;
  const due = goal.due <= today ? addDays(goal.due, weeks * 7) : goal.due;
  const open = new Set(stagesOf(goal, state, today).filter((x) => !x.closed).map((x) => x.stage.id));
  const stages = goal.stages.map((x) => {
    if (!open.has(x.id)) return x;
    const later = addDays(x.due, weeks * 7);
    // A stage that was inside the goal's term stays inside it.
    return { ...x, due: x.due <= goal.due && later > due ? due : later };
  });
  return { goal: { ...goal, due, stages }, weeks };
}
