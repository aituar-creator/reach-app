/** Calendar day, "2027-01-04". Compared as text. */
export type Day = string;
export type Area = 'body' | 'business' | 'study' | 'other';

/** What a person typed: "69", "71–74", "7:30" or "A1–A2". Numbers are there only when it has them. */
export interface Value {
  text: string;
  low: number | null;
  high: number | null;
}

export interface Stage {
  id: string;
  due: Day;
  target: Value;
  /** Only for a stage without a number, such as a pilot. The others close by results. */
  closed: Day | null;
}

/**
 * line: last three weigh-ins against the plan line.
 * stages: a dated stage is late after a week.
 * average: only the average is shown, no status.
 */
export type Rule = 'line' | 'stages' | 'average';

export interface Goal {
  id: string;
  area: Area;
  name: string;
  unit: string;
  /** What the first screen shows as the start. */
  start: Value;
  finish: Value;
  due: Day;
  /** Where the current plan begins. Editing the goal moves it to that day. */
  base: { date: Day; value: Value };
  rule: Rule;
  /** "sleep" takes the hours from the morning marks. */
  source: 'results' | 'sleep';
  /** One press of plus or minus when a result is entered. */
  step: number;
  /** Short words under the numbers. */
  note: string;
  stages: Stage[];
  removed: Day | null;
}

export interface Result {
  id: string;
  goalId: string;
  date: Day;
  value: number;
}

export interface Minimum {
  name: string;
  minutes: number;
}

export interface Action {
  id: string;
  goalIds: string[];
  name: string;
  minutes: number | null;
  /** "17:30" or nothing. */
  time: string | null;
  /** 0 is Monday. */
  weekdays: number[];
  /** Set when the action is for one day only; weekdays are ignored then. */
  once: Day | null;
  /** Days on which this action was taken out once. */
  skip: Day[];
  /** The short version for a hard day. */
  min: Minimum | null;
  /** Bedtime is confirmed the next morning. */
  bed: boolean;
  removed: Day | null;
}

/** A copy of an action inside a day, so that later changes do not touch the past. */
export interface PlanItem {
  id: string;
  goalIds: string[];
  area: Area | null;
  name: string;
  minutes: number | null;
  time: string | null;
  min: Minimum | null;
  bed: boolean;
}

export interface DayRecord {
  date: Day;
  plan: PlanItem[];
  done: string[];
  /** Items done only in their short version. */
  minDone: string[];
  minimum: boolean;
  morning: boolean;
  closed: boolean;
  /** Hours slept in the night before this day. */
  sleep: number | null;
  energy: number | null;
  note: string;
}

export interface Settings {
  format: number;
  start: Day;
  /** Minutes from midnight. */
  evening: number;
  lastCopy: Day | null;
}

export interface State {
  settings: Settings;
  goals: Goal[];
  results: Result[];
  actions: Action[];
  days: DayRecord[];
}
