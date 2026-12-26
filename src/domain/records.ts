import { addDays, weekday } from './dates.ts';
import { LIMIT, planFor } from './day.ts';
import type { Action, Day, DayRecord, Goal, Result, State } from './types.ts';

/** Every change takes the old state and returns a new one; nothing is changed in place. */

export const FORMAT = 1;
/** Starts with the time, so ids sort in the order they were made. */
export const newId = (now = Date.now()): string => `${now.toString(36).padStart(9, '0')}-${crypto.randomUUID().slice(0, 8)}`;

export const emptyState = (start: Day): State => ({
  settings: { format: FORMAT, start, evening: 21 * 60, lastCopy: null },
  goals: [],
  results: [],
  actions: [],
  days: [],
});

const emptyDay = (date: Day): DayRecord => ({
  date,
  plan: [],
  done: [],
  minDone: [],
  minimum: false,
  morning: false,
  closed: false,
  sleep: null,
  energy: null,
  note: '',
});

/** Run when the app opens: days when it stayed closed get the plan they had. */
export function openDay(state: State, today: Day): State {
  if (today < state.settings.start) return state;
  const known = new Set(state.days.map((d) => d.date));
  const fresh: DayRecord[] = [];
  for (let d = state.settings.start; d <= today; d = addDays(d, 1))
    if (!known.has(d)) fresh.push({ ...emptyDay(d), plan: planFor(d, state.actions, state.goals) });
  if (!fresh.length) return state;
  return { ...state, days: [...state.days, ...fresh].sort((a, b) => (a.date < b.date ? -1 : 1)) };
}

/** Today follows the week when it is edited; past days never do. */
function withToday(state: State, today: Day): State {
  return {
    ...state,
    days: state.days.map((d) => {
      if (d.date !== today) return d;
      const plan = planFor(today, state.actions, state.goals);
      const has = (id: string) => plan.some((p) => p.id === id);
      return { ...d, plan, done: d.done.filter(has), minDone: d.minDone.filter(has) };
    }),
  };
}

const put = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

/** Only today and yesterday can be changed. */
export const canEdit = (date: Day, today: Day): boolean => date === today || date === addDays(today, -1);

export function editDay(state: State, date: Day, today: Day, change: (d: DayRecord) => Partial<DayRecord>): State {
  if (!canEdit(date, today)) return state;
  return { ...state, days: state.days.map((d) => (d.date === date ? { ...d, ...change(d), date } : d)) };
}

const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

export const toggle = (state: State, date: Day, today: Day, id: string, short = false): State =>
  editDay(state, date, today, (d) => {
    if (!d.plan.some((p) => p.id === id)) return {};
    return short ? { minDone: flip(d.minDone, id) } : { done: flip(d.done, id) };
  });

export interface Morning {
  sleep: number | null;
  energy: number | null;
  /** Whether yesterday ended in bed on time. Nothing means it was not answered. */
  bed: boolean | null;
}

export function saveMorning(state: State, today: Day, m: Morning): State {
  const next = editDay(state, today, today, () => ({ morning: true, sleep: m.sleep, energy: m.energy }));
  if (m.bed === null) return next;
  return editDay(next, addDays(today, -1), today, (d) => {
    const ids = d.plan.filter((p) => p.bed).map((p) => p.id);
    const rest = d.done.filter((id) => !ids.includes(id));
    return { done: m.bed ? [...rest, ...ids] : rest };
  });
}

export const saveResult = (state: State, r: Result): State => ({ ...state, results: put(state.results, r) });
export const removeResult = (state: State, id: string): State => ({
  ...state,
  results: state.results.filter((r) => r.id !== id),
});

export const saveGoal = (state: State, goal: Goal, today: Day): State =>
  withToday({ ...state, goals: put(state.goals, goal) }, today);

export const hideGoal = (state: State, id: string, today: Day, hidden = true): State =>
  withToday(
    { ...state, goals: state.goals.map((g) => (g.id === id ? { ...g, removed: hidden ? today : null } : g)) },
    today,
  );

/** The nearest day, today included, on which a weekday comes. */
export const nearest = (day: number, today: Day): Day => addDays(today, (day - weekday(today) + 7) % 7);

export class PlanFull extends Error {}

function checkRoom(state: State, action: Action, today: Day): void {
  const dates = action.once ? [action.once] : action.weekdays.map((w) => nearest(w, today));
  for (const d of dates)
    if (planFor(d, state.actions, state.goals).length > LIMIT) throw new PlanFull(`more than ${LIMIT} on ${d}`);
}

/** For every such weekday from now on, or, with `once` set, for that date only. */
export function saveAction(state: State, action: Action, today: Day): State {
  const next = { ...state, actions: put(state.actions, action) };
  checkRoom(next, action, today);
  return withToday(next, today);
}

/** «Только один раз»: the weekly action skips the date and a copy takes its place. */
export function saveActionOnce(state: State, action: Action, date: Day, today: Day): State {
  const old = state.actions.find((a) => a.id === action.id);
  if (!old || old.once) return saveAction(state, { ...action, once: date }, today);
  const skipped = { ...old, skip: old.skip.includes(date) ? old.skip : [...old.skip, date] };
  const copy: Action = { ...action, id: newId(), once: date, skip: [] };
  const next = { ...state, actions: put(put(state.actions, skipped), copy) };
  checkRoom(next, copy, today);
  const out = withToday(next, today);
  if (date !== today) return out;
  // A mark made before the edit moves to the copy.
  const was = state.days.find((d) => d.date === today);
  const move = (ids: string[], had?: string[]) => (had?.includes(old.id) ? [...ids, copy.id] : ids);
  return editDay(out, today, today, (d) => ({ done: move(d.done, was?.done), minDone: move(d.minDone, was?.minDone) }));
}

/** Takes the action out of one weekday, or out of one date only. */
export function dropAction(state: State, id: string, date: Day, today: Day, onlyOnce: boolean): State {
  const actions = state.actions.map((a) => {
    if (a.id !== id) return a;
    if (a.once) return { ...a, removed: today };
    if (onlyOnce) return { ...a, skip: a.skip.includes(date) ? a.skip : [...a.skip, date] };
    const weekdays = a.weekdays.filter((w) => w !== weekday(date));
    return weekdays.length ? { ...a, weekdays } : { ...a, removed: today };
  });
  return withToday({ ...state, actions }, today);
}

/** Where each record lives in the phone, one key for each. */
function entries(s: State): Map<string, unknown> {
  const out = new Map<string, unknown>([['settings', s.settings]]);
  // The order of goals and actions is the person's own, so it is kept apart.
  out.set('order', { goals: s.goals.map((g) => g.id), actions: s.actions.map((a) => a.id) });
  for (const g of s.goals) out.set(`goal/${g.id}`, g);
  for (const a of s.actions) out.set(`action/${a.id}`, a);
  for (const r of s.results) out.set(`result/${r.id}`, r);
  for (const d of s.days) out.set(`day/${d.date}`, d);
  return out;
}

export type Change = { key: string; value: unknown } | { key: string; value?: undefined };

/** Only what is new: a press on one mark writes one day, not the whole year. */
export function changes(before: State | null, after: State): Change[] {
  const old = before ? entries(before) : new Map<string, unknown>();
  const now = entries(after);
  const out: Change[] = [];
  for (const [key, value] of now) {
    const was = old.get(key);
    if (was !== value && !(key === 'order' && JSON.stringify(was) === JSON.stringify(value))) out.push({ key, value });
  }
  for (const key of old.keys()) if (!now.has(key)) out.push({ key });
  return out;
}

/** Puts records back together. Unknown keys are left alone. Nothing saved yet gives null. */
export function assemble(saved: Map<string, unknown>): State | null {
  const settings = saved.get('settings') as State['settings'] | undefined;
  if (!settings) return null;
  const pick = <T>(prefix: string) => [...saved].filter(([k]) => k.startsWith(prefix)).map(([, v]) => v as T);
  const order = (saved.get('order') ?? { goals: [], actions: [] }) as { goals: string[]; actions: string[] };
  const sorted = <T extends { id: string }>(list: T[], ids: string[]) => {
    const at = (x: T) => (ids.includes(x.id) ? ids.indexOf(x.id) : ids.length);
    return list.sort((a, b) => at(a) - at(b));
  };
  return {
    settings,
    goals: sorted(pick<Goal>('goal/'), order.goals),
    actions: sorted(pick<Action>('action/'), order.actions),
    // Two results of one day keep the order in which they were entered.
    results: pick<Result>('result/').sort((a, b) => (a.date + a.id < b.date + b.id ? -1 : 1)),
    days: pick<DayRecord>('day/').sort((a, b) => (a.date < b.date ? -1 : 1)),
  };
}
