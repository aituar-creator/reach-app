import { parseValue, ruleFor } from './goal.ts';
import { emptyState } from './records.ts';
import type { Action, Day, DayRecord, Goal, State } from './types.ts';

/** Made-up data for the tests only. */
export const START: Day = '2027-01-01';

export function goal(x: Omit<Partial<Goal>, 'start' | 'finish' | 'stages'> & { name: string; start?: string; finish?: string; stages?: [Day, string][] }): Goal {
  const start = parseValue(x.start ?? '0');
  return {
    id: x.name,
    area: 'other',
    unit: '',
    due: '2027-12-31',
    base: { date: START, value: start },
    ...ruleFor(x.name),
    step: 1,
    note: '',
    removed: null,
    ...x,
    start,
    finish: parseValue(x.finish ?? '10'),
    stages: (x.stages ?? []).map(([due, t], i) => ({ id: `s${i}`, due, target: parseValue(t), closed: null })),
  };
}

export const action = (id: string, x: Partial<Action> = {}): Action => ({
  id,
  goalIds: [],
  name: id,
  minutes: 10,
  time: null,
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  once: null,
  skip: [],
  min: null,
  bed: false,
  removed: null,
  ...x,
});

export const day = (date: Day, size: number, x: Partial<DayRecord> = {}): DayRecord => ({
  date,
  plan: Array.from({ length: size }, (_, i) => ({
    id: `p${i}`,
    goalIds: [],
    area: null,
    name: `p${i}`,
    minutes: 10,
    time: null,
    min: null,
    bed: false,
  })),
  done: [],
  minDone: [],
  minimum: false,
  morning: false,
  closed: false,
  sleep: null,
  energy: null,
  note: '',
  ...x,
});

export const state = (x: Partial<State> = {}): State => ({ ...emptyState(START), ...x });
export const marks = (n: number): string[] => Array.from({ length: n }, (_, i) => `p${i}`);
