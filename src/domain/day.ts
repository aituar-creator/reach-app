import { addDays, dayOf, monday, weekday } from './dates.ts';
import type { Action, Area, Day, DayRecord, Goal, PlanItem, State } from './types.ts';

export const LIMIT = 5;

/** none: no plan or before the start. open: today, still going on. */
export type Outcome = 'bright' | 'mid' | 'empty' | 'open' | 'none' | 'future';

export function areaOf(action: Pick<Action, 'goalIds' | 'bed'>, goals: Goal[]): Area | null {
  if (action.bed) return null;
  for (const id of action.goalIds) {
    const g = goals.find((x) => x.id === id);
    if (g) return g.area;
  }
  return null;
}

/** An action goes away together with all of its goals and comes back with any of them. */
const alive = (a: Action, goals: Goal[]) =>
  !a.removed && (a.goalIds.length === 0 || a.goalIds.some((id) => goals.some((g) => g.id === id && !g.removed)));

export function planFor(date: Day, actions: Action[], goals: Goal[]): PlanItem[] {
  return actions
    .filter((a) => alive(a, goals) && !a.skip.includes(date))
    .filter((a) => (a.once ? a.once === date : a.weekdays.includes(weekday(date))))
    .sort((a, b) => +a.bed - +b.bed)
    .map((a) => ({
      id: a.id,
      goalIds: a.goalIds,
      area: areaOf(a, goals),
      name: a.name,
      minutes: a.minutes,
      time: a.time,
      min: a.min,
      bed: a.bed,
    }));
}

/** What the marks give, whether or not the day is over. */
export function score(day: DayRecord): 'bright' | 'mid' | 'empty' | 'none' {
  const all = day.plan.length;
  if (!all) return 'none';
  const done = day.plan.filter((p) => day.done.includes(p.id)).length;
  if (done >= (all <= 2 ? all : all - 1)) return 'bright';
  const min = day.plan.filter((p) => p.min);
  const minDone = min.length > 0 && min.every((p) => day.done.includes(p.id) || day.minDone.includes(p.id));
  return minDone || done * 2 >= all ? 'mid' : 'empty';
}

export function outcome(state: State, date: Day, today: Day): Outcome {
  if (date > today) return 'future';
  if (date < state.settings.start) return 'none';
  const day = state.days.find((d) => d.date === date);
  if (!day) return 'none';
  const s = score(day);
  return date === today && !day.closed && s === 'empty' ? 'open' : s;
}

/** Empty days in a row right before today. Days without a plan neither count nor break the row. */
export function missedInRow(state: State, today: Day): number {
  let n = 0;
  for (let d = addDays(today, -1); d >= state.settings.start; d = addDays(d, -1)) {
    const o = outcome(state, d, today);
    if (o === 'empty') n += 1;
    else if (o !== 'none') break;
  }
  return n;
}

export type Moment = 'morning' | 'day' | 'evening' | 'closed';

export function moment(state: State, now: Date): Moment {
  const today = dayOf(now);
  const day = state.days.find((d) => d.date === today);
  if (day?.closed) return 'closed';
  const minutes = now.getHours() * 60 + now.getMinutes();
  // After midnight the day is still yesterday's, so it is evening.
  const calendar = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (calendar > today || minutes >= state.settings.evening) return 'evening';
  return day?.morning ? 'day' : 'morning';
}

/** On how many days of the week each part of life has something planned. */
export function weekBalance(state: State, date: Day): Record<'body' | 'business' | 'study', number> {
  const out = { body: 0, business: 0, study: 0 };
  for (let i = 0; i < 7; i++) {
    const areas = new Set(planFor(addDays(monday(date), i), state.actions, state.goals).map((p) => p.area));
    for (const k of ['body', 'business', 'study'] as const) if (areas.has(k)) out[k] += 1;
  }
  return out;
}

export function yearTotals(state: State, year: number, today: Day): { bright: number; mid: number; empty: number } {
  const out = { bright: 0, mid: 0, empty: 0 };
  for (const d of state.days) {
    if (!d.date.startsWith(`${year}-`)) continue;
    const o = outcome(state, d.date, today);
    if (o === 'bright' || o === 'mid' || o === 'empty') out[o] += 1;
  }
  return out;
}
