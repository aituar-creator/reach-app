import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, dayOf, isDay, quarterEnds, week, weekday } from './dates.ts';
import { missedInRow, moment, outcome, planFor, score, weekBalance, yearTotals } from './day.ts';
import { action, day, goal, marks, state } from './fixtures.ts';

const TABLE: Record<number, string[]> = {
  5: ['empty', 'empty', 'empty', 'mid', 'bright', 'bright'],
  4: ['empty', 'empty', 'mid', 'bright', 'bright'],
  3: ['empty', 'empty', 'bright', 'bright'],
  2: ['empty', 'mid', 'bright'],
  1: ['empty', 'bright'],
};
for (const [size, row] of Object.entries(TABLE))
  test(`day of ${size}: ${row.join(', ')}`, () => {
    row.forEach((want, n) => assert.equal(score(day('2027-01-04', +size, { done: marks(n) })), want, `${n} done`));
  });

test('the whole minimum makes the day at least middle', () => {
  const d = day('2027-01-04', 5);
  d.plan[0]!.min = d.plan[1]!.min = { name: 'short', minutes: 5 };
  assert.equal(score({ ...d, minDone: ['p0'] }), 'empty');
  assert.equal(score({ ...d, minDone: ['p0', 'p1'] }), 'mid');
  assert.equal(score({ ...d, minDone: ['p0'], done: ['p1'] }), 'mid', 'the full version covers the short one');
  assert.equal(score({ ...d, minDone: ['p0', 'p1'], done: marks(4) }), 'bright', 'and never makes it worse');
});
test('short versions alone do not make a bright day', () => {
  const d = day('2027-01-04', 2);
  d.plan.forEach((p) => (p.min = { name: 'short', minutes: 5 }));
  assert.equal(score({ ...d, minDone: marks(2) }), 'mid');
});

test('today stays open until it is closed, yesterday does not', () => {
  const s = state({ days: [day('2027-01-04', 5), day('2027-01-05', 5)] });
  assert.equal(outcome(s, '2027-01-05', '2027-01-05'), 'open');
  assert.equal(outcome(s, '2027-01-04', '2027-01-05'), 'empty');
  s.days[1]!.closed = true;
  assert.equal(outcome(s, '2027-01-05', '2027-01-05'), 'empty');
});
test('days before the start, without a plan and ahead are not misses', () => {
  const s = state({ days: [day('2027-01-02', 0)] });
  assert.equal(outcome(s, '2026-12-31', '2027-01-05'), 'none');
  assert.equal(outcome(s, '2027-01-02', '2027-01-05'), 'none');
  const old = state({ days: [day('2026-12-30', 5)] });
  assert.equal(outcome(old, '2026-12-30', '2027-01-05'), 'none', 'even when something was written down');
  assert.equal(outcome(s, '2027-01-06', '2027-01-05'), 'future');
});

test('misses in a row', () => {
  const s = (...sizes: [number, number][]) =>
    state({ days: sizes.map(([size, n], i) => day(addDays('2027-01-01', i), size, { done: marks(n) })) });
  const at = (x: ReturnType<typeof s>) => missedInRow(x, addDays('2027-01-01', x.days.length));
  assert.equal(at(s([5, 5])), 0);
  assert.equal(at(s([5, 5], [5, 0])), 1);
  assert.equal(at(s([5, 0], [5, 1])), 2);
  assert.equal(at(s([5, 0], [5, 3], [5, 0])), 1, 'a middle day breaks the row');
  assert.equal(at(s([5, 0], [0, 0], [5, 0])), 2, 'a day without a plan does not');
});

test('a day lasts until 4 in the morning', () => {
  assert.equal(dayOf(new Date(2027, 0, 5, 0, 30)), '2027-01-04');
  assert.equal(dayOf(new Date(2027, 0, 5, 3, 59)), '2027-01-04');
  assert.equal(dayOf(new Date(2027, 0, 5, 4, 0)), '2027-01-05');
  assert.equal(dayOf(new Date(2027, 0, 1, 1, 0)), '2026-12-31');
});
test('which screen comes first', () => {
  const s = state({ days: [day('2027-01-04', 5)] });
  const at = (h: number, m = 0, d = 4) => moment(s, new Date(2027, 0, d, h, m));
  assert.equal(at(8), 'morning');
  s.days[0]!.morning = true;
  assert.equal(at(8), 'day');
  assert.equal(at(20, 59), 'day');
  assert.equal(at(21), 'evening');
  assert.equal(at(0, 30, 5), 'evening', 'after midnight it is still the same evening');
  s.days[0]!.closed = true;
  assert.equal(at(22), 'closed');
  assert.equal(at(8, 0, 5), 'morning');
});

test('weeks of the year', () => {
  assert.deepEqual(week('2027-01-01'), { number: 1, of: 52 });
  assert.deepEqual(week('2027-01-03'), { number: 1, of: 52 });
  assert.deepEqual(week('2027-01-10'), { number: 1, of: 52 });
  assert.deepEqual(week('2027-01-11'), { number: 2, of: 52 });
  assert.deepEqual(week('2027-12-31'), { number: 52, of: 52 });
  assert.deepEqual(week('2026-12-31'), { number: 53, of: 53 });
  assert.deepEqual(week('2024-12-31'), { number: 52, of: 52 });
});
test('dates', () => {
  assert.equal(weekday('2027-01-01'), 4);
  assert.equal(weekday('2027-01-04'), 0);
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-12-31', 1), '2028-01-01');
  assert.ok(isDay('2027-02-28') && !isDay('2027-02-29') && !isDay('2027-13-01') && !isDay('7 января'));
  assert.deepEqual(quarterEnds('2027-01-01', '2027-12-31'), ['2027-03-31', '2027-06-30', '2027-09-30', '2027-12-31']);
  assert.deepEqual(quarterEnds('2027-03-31', '2027-08-01'), ['2027-06-30']);
});

test('plan of a day', () => {
  const goals = [goal({ name: 'A', area: 'body' }), goal({ name: 'B', area: 'study', removed: '2027-01-02' })];
  const actions = [
    action('bed', { bed: true, goalIds: ['A'] }),
    action('mon', { weekdays: [0], goalIds: ['A'] }),
    action('gone', { removed: '2027-01-01' }),
    action('hidden', { goalIds: ['B'] }),
    action('both', { goalIds: ['B', 'A'] }),
    action('once', { once: '2027-01-05', weekdays: [] }),
    action('skip', { skip: ['2027-01-04'] }),
  ];
  assert.deepEqual(planFor('2027-01-04', actions, goals).map((p) => p.id), ['mon', 'both', 'bed']);
  assert.deepEqual(planFor('2027-01-05', actions, goals).map((p) => p.id), ['both', 'once', 'skip', 'bed']);
});
test('days a week for each part of life, without bedtime', () => {
  const s = state({
    goals: [goal({ name: 'A', area: 'body' }), goal({ name: 'B', area: 'business' })],
    actions: [
      action('a', { goalIds: ['A'], weekdays: [0, 2, 4] }),
      action('a2', { goalIds: ['A'], weekdays: [0] }),
      action('b', { goalIds: ['B'], weekdays: [5] }),
      action('bed', { goalIds: ['A'], bed: true }),
      action('review', { weekdays: [6] }),
    ],
  });
  assert.deepEqual(weekBalance(s, '2027-01-06'), { body: 3, business: 1, study: 0 });
});
test('year totals', () => {
  const s = state({
    days: [day('2027-01-01', 5, { done: marks(5) }), day('2027-01-02', 5, { done: marks(3) }), day('2027-01-03', 5), day('2027-01-04', 5)],
  });
  assert.deepEqual(yearTotals(s, 2027, '2027-01-04'), { bright: 1, mid: 1, empty: 1 });
});
