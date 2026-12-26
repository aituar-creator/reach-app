import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lost, makeCopy, openCopy, summary } from './copy.ts';
import { score } from './day.ts';
import { action, day, goal, marks, START, state } from './fixtures.ts';
import {
  assemble, changes, newId, dropAction, editDay, emptyState, hideGoal, openDay, PlanFull, removeResult, saveAction, saveActionOnce, saveGoal, saveMorning, saveResult, toggle,
} from './records.ts';
import type { State } from './types.ts';

const ids = (s: State, date: string) => s.days.find((d) => d.date === date)!.plan.map((p) => p.id);
const T = '2027-01-06'; // Wednesday
const base = () => openDay(state({ goals: [goal({ name: 'A' })], actions: [action('a', { goalIds: ['A'] }), action('b')] }), T);

test('days when the app stayed closed get their plan', () => {
  const s = base();
  assert.equal(s.days.length, 6);
  assert.deepEqual(ids(s, '2027-01-02'), ['a', 'b']);
  assert.equal(openDay(s, T), s, 'opening again changes nothing');
  assert.equal(openDay(s, '2026-12-01'), s, 'a clock set back changes nothing');
  assert.equal(openDay(s, '2027-01-08').days.length, 8);
});
test('editing the week changes today and leaves the past', () => {
  let s = toggle(base(), T, T, 'a');
  s = saveAction(s, action('c'), T);
  assert.deepEqual(ids(s, T), ['a', 'b', 'c']);
  assert.deepEqual(s.days.at(-1)!.done, ['a'], 'marks stay');
  assert.deepEqual(ids(s, '2027-01-05'), ['a', 'b']);
  s = saveAction(s, { ...s.actions[0]!, name: 'renamed' }, T);
  assert.equal(s.days.at(-1)!.plan[0]!.name, 'renamed');
  assert.equal(s.days[0]!.plan[0]!.name, 'a');
});
test('taking an action out of one weekday or one date', () => {
  const always = dropAction(base(), 'b', T, T, false);
  assert.deepEqual(ids(always, T), ['a']);
  assert.deepEqual(ids(openDay(always, '2027-01-13'), '2027-01-07'), ['a', 'b']);
  assert.deepEqual(ids(openDay(always, '2027-01-13'), '2027-01-13'), ['a']);
  const once = dropAction(base(), 'b', T, T, true);
  assert.deepEqual(ids(once, T), ['a']);
  assert.deepEqual(ids(openDay(once, '2027-01-13'), '2027-01-13'), ['a', 'b']);
});
test('a one-time change keeps the mark and leaves the next week alone', () => {
  let s = toggle(base(), T, T, 'b');
  s = saveActionOnce(s, { ...s.actions[1]!, minutes: 45 }, T, T);
  const today = s.days.at(-1)!;
  assert.deepEqual(today.plan.map((p) => p.minutes), [10, 45]);
  assert.deepEqual(today.done, [today.plan[1]!.id]);
  assert.deepEqual(openDay(s, '2027-01-13').days.at(-1)!.plan.map((p) => p.minutes), [10, 10]);
});
test('five is the limit', () => {
  let s = base();
  for (const x of ['c', 'd', 'e']) s = saveAction(s, action(x), T);
  assert.throws(() => saveAction(s, action('f'), T), PlanFull);
  assert.throws(() => saveAction(s, action('f', { weekdays: [0] }), T), PlanFull);
  assert.equal(saveAction(s, { ...s.actions[4]!, name: 'edited' }, T).actions.length, 5, 'editing a full day is fine');
});
test('a hidden goal takes its actions along and brings them back', () => {
  const hidden = hideGoal(base(), 'A', T);
  assert.deepEqual(ids(hidden, T), ['b']);
  assert.deepEqual(ids(hidden, '2027-01-05'), ['a', 'b']);
  assert.deepEqual(ids(hideGoal(hidden, 'A', T, false), T), ['a', 'b']);
});
test('only today and yesterday can be marked', () => {
  const s = base();
  assert.equal(toggle(s, '2027-01-04', T, 'a'), s);
  assert.deepEqual(toggle(s, '2027-01-05', T, 'a').days.at(-2)!.done, ['a']);
  assert.deepEqual(toggle(s, T, T, 'nothing').days.at(-1)!.done, []);
  assert.deepEqual(toggle(toggle(s, T, T, 'a'), T, T, 'a').days.at(-1)!.done, []);
});
test('bedtime confirmed in the morning makes yesterday bright', () => {
  let s = state({ actions: [action('bed', { bed: true }), ...['a', 'b', 'c', 'd'].map((x) => action(x))] });
  s = openDay(s, '2027-01-05');
  for (const x of ['a', 'b', 'c']) s = toggle(s, '2027-01-05', '2027-01-05', x);
  assert.equal(score(s.days.at(-1)!), 'mid');
  s = openDay(s, T);
  const yes = saveMorning(s, T, { sleep: 7.5, energy: 4, bed: true });
  assert.equal(score(yes.days.at(-2)!), 'bright');
  assert.deepEqual([yes.days.at(-1)!.sleep, yes.days.at(-1)!.morning, yes.days.at(-1)!.done], [7.5, true, []]);
  assert.equal(score(saveMorning(yes, T, { sleep: 7, energy: 4, bed: false }).days.at(-2)!), 'mid', 'and can be taken back');
  assert.equal(score(saveMorning(yes, T, { sleep: 7, energy: 4, bed: null }).days.at(-2)!), 'bright', 'no answer changes nothing');
});

test('one mark writes one record', () => {
  const s = base();
  assert.deepEqual(changes(s, toggle(s, T, T, 'a')).map((c) => c.key), [`day/${T}`]);
  assert.deepEqual(changes(s, s), []);
  const r = saveResult(s, { id: 'r', goalId: 'A', date: T, value: 1 });
  assert.deepEqual(changes(s, r).map((c) => c.key), ['result/r']);
  assert.deepEqual(changes(r, removeResult(r, 'r')), [{ key: 'result/r' }]);
  const g = saveGoal(s, goal({ name: 'B' }), T);
  assert.ok(changes(s, g).some((c) => c.key === 'order'));
});
const apply = (map: Map<string, unknown>, before: State | null, after: State) => {
  for (const c of changes(before, after)) c.value === undefined ? map.delete(c.key) : map.set(c.key, structuredClone(c.value));
  // The phone returns keys sorted by name, not in the order they were written.
  return new Map([...map].sort(([a], [b]) => (a < b ? -1 : 1)));
};
test('what was saved comes back the same, in the same order', () => {
  let s = saveGoal(base(), goal({ name: '0 first by name, second by order' }), T);
  s = saveResult(saveResult(s, { id: 'z', goalId: 'A', date: '2027-01-02', value: 1 }), { id: 'y', goalId: 'A', date: '2027-01-03', value: 2 });
  let saved = apply(new Map([['trial', { tick: true }]]), null, s);
  assert.deepEqual(assemble(saved), s);
  const next = toggle(removeResult(s, 'z'), T, T, 'b');
  saved = apply(saved, s, next);
  assert.deepEqual(assemble(saved), next);
  assert.deepEqual(saved.get('trial'), { tick: true });
  assert.equal(assemble(new Map()), null);
});

test('two results of one day keep their order after a restart', () => {
  let s = base();
  for (let i = 0; i < 20; i++) s = saveResult(s, { id: newId(1_800_000_000_000 + i * 1000), goalId: 'A', date: T, value: i });
  assert.deepEqual(assemble(apply(new Map(), null, s))!.results.map((r) => r.value), s.results.map((r) => r.value));
});

test('a copy opens as it was saved', () => {
  const s = saveResult(toggle(base(), T, T, 'a'), { id: 'r', goalId: 'A', date: T, value: 69.4 });
  const opened = openCopy(JSON.stringify(makeCopy(s, new Date(2027, 0, 6))));
  assert.ok(opened.ok);
  assert.deepEqual(opened.copy.state, s);
});
test('a wrong or damaged file is refused', () => {
  const file = () => JSON.parse(JSON.stringify(makeCopy(base(), new Date())));
  const problem = (x: unknown) => {
    const o = openCopy(typeof x === 'string' ? x : JSON.stringify(x));
    return o.ok ? 'opened' : o.problem;
  };
  assert.equal(problem(''), 'not-json');
  assert.equal(problem('{"format": 1, "app"'), 'not-json');
  for (const x of ['null', '[]', '5', '{"tick":true,"format":1}']) assert.equal(problem(x), 'not-ours', x);
  assert.equal(problem({ ...file(), format: 2 }), 'newer');
  assert.equal(problem({ ...file(), savedAt: 'вчера' }), 'damaged');
  const broken: ((s: any) => void)[] = [
    (s) => delete s.goals,
    (s) => (s.goals[0].due = '2027-02-30'),
    (s) => (s.goals[0].finish = 90),
    (s) => (s.actions[0].weekdays = [7]),
    (s) => (s.days[0].done = null),
    (s) => (s.days[0].sleep = '7'),
    (s) => s.days.push(s.days[0]),
    (s) => s.results.push({ id: 'r', goalId: 'A', date: T, value: null }),
  ];
  for (const b of broken) {
    const f = file();
    b(f.state);
    assert.equal(problem(f), 'damaged', String(b));
  }
});
test('what a restore would lose', () => {
  const copy = state({ goals: [goal({ name: 'A' })], days: [day('2027-01-01', 5, { done: marks(1) })] });
  const now = state({
    goals: [...copy.goals, goal({ name: 'B' }), goal({ name: 'C', removed: T })],
    days: [...copy.days, day('2027-01-02', 5), day('2027-01-03', 5, { note: 'x' })],
    results: [{ id: 'r', goalId: 'A', date: '2027-01-04', value: 1 }],
  });
  assert.deepEqual(summary(now), { goals: 2, days: 2, last: '2027-01-04' });
  assert.deepEqual(summary(emptyState(START)), { goals: 0, days: 0, last: null });
  assert.deepEqual(lost(now, copy), { days: 1, results: 1, goals: 2 });
  assert.deepEqual(lost(copy, now), { days: 0, results: 0, goals: 0 });
});
test('a day cannot be moved to another date', () => {
  assert.equal(editDay(base(), T, T, () => ({ date: '2020-01-01' })).days.at(-1)!.date, T);
});
