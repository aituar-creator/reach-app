import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays } from './dates.ts';
import { day, goal, START, state } from './fixtures.ts';
import { averageOf, currentOf, easier, parseValue, planLine, ruleFor, spread, stagesOf, statusOf, stepFor } from './goal.ts';
import type { Day, Goal, Result } from './types.ts';

const results = (g: Goal, ...xs: [Day, number][]): Result[] => xs.map(([date, value], i) => ({ id: `${g.id}${i}`, goalId: g.id, date, value }));
const near = (a: number | null, b: number) => assert.ok(a !== null && Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test('what a person types', () => {
  const v = (s: string) => [parseValue(s).low, parseValue(s).high];
  assert.deepEqual(v('69'), [69, 69]);
  assert.deepEqual(v(' 77,5 '), [77.5, 77.5]);
  assert.deepEqual(v('71–74'), [71, 74]);
  assert.deepEqual(v('71 - 74'), [71, 74]);
  assert.deepEqual(v('7:30'), [7.5, 7.5]);
  assert.deepEqual(v('A1–A2'), [null, null]);
  assert.deepEqual(v('черновик'), [null, null]);
  assert.deepEqual([v('73 кг'), v('3 книги'), v('76–77 кг')], [[73, 73], [3, 3], [76, 77]]);
  assert.deepEqual([v('1-я глава'), v('книга 1'), v('2 раза в неделю')], [[null, null], [null, null], [null, null]]);
  assert.equal(parseValue('3 книги').text, '3 книги');
  assert.deepEqual([parseValue('71-74').text, parseValue('71-74').low, parseValue('1-я глава').text], ['71–74', 71, '1-я глава']);
  assert.deepEqual(v(''), [null, null]);
});
test('weight and sleep get their own rules', () => {
  assert.equal(ruleFor('Вес').rule, 'line');
  assert.equal(ruleFor('вес, кг').rule, 'line');
  assert.equal(ruleFor('Весенний марафон').rule, 'stages');
  assert.deepEqual(ruleFor('Сон'), { rule: 'average', source: 'sleep' });
});

const weight = goal({ name: 'Вес', start: '70', finish: '74–76', stages: [['2027-03-31', '71'], ['2027-06-30', '72'], ['2027-09-30', '73']] });

test('the plan line goes through the stages to the finish', () => {
  near(planLine(weight, START), 70);
  near(planLine(weight, '2026-12-01'), 70);
  near(planLine(weight, '2027-02-14'), 70 + 44 / 89);
  near(planLine(weight, '2027-03-31'), 71);
  near(planLine(weight, '2027-12-31'), 74);
  near(planLine(weight, '2028-02-01'), 74);
});
test('someone exactly on the plan is never late', () => {
  for (let n = 14; n < 360; n += 7) {
    const at = (k: number): [Day, number] => [addDays(START, n - k), planLine(weight, addDays(START, n - k))!];
    const s = state({ results: results(weight, at(14), at(7), at(0)) });
    // A straight line has no lag; where the line bends, the lag stays far below the limit.
    assert.notEqual(statusOf(weight, s, addDays(START, n)).kind, 'behind', `day ${n}`);
  }
});
test('weight is late from half a kilo', () => {
  const at = (minus: number) => {
    const days = [35, 42, 49].map((n) => addDays(START, n));
    return statusOf(weight, state({ results: results(weight, ...days.map((d): [Day, number] => [d, planLine(weight, d)! - minus])) }), days[2]!);
  };
  assert.equal(at(0.4).kind, 'on');
  const late = at(0.5);
  assert.ok(late.kind === 'behind' && 'gap' in late);
  near(late.gap, 0.5);
});
test('one odd weigh-in or fewer than three change nothing', () => {
  const on = (...xs: [Day, number][]) => statusOf(weight, state({ results: results(weight, ...xs) }), '2027-02-20').kind;
  assert.equal(on(), 'on');
  assert.equal(on(['2027-02-01', 65], ['2027-02-08', 65]), 'on');
  assert.equal(on(['2027-02-01', 65], ['2027-02-08', 65], ['2027-02-08', 65]), 'on', 'twice a day is one day');
  assert.equal(on(['2027-02-01', 70.4], ['2027-02-08', 70.5], ['2027-02-15', 69.4]), 'on');
});
test('weigh-ins from before an edit do not count', () => {
  const g: Goal = { ...weight, base: { date: '2027-03-01', value: parseValue('69') } };
  const old = results(g, ['2027-02-01', 60], ['2027-02-08', 60], ['2027-02-15', 60]);
  assert.equal(statusOf(g, state({ results: old }), '2027-03-02').kind, 'on');
});
test('losing weight works the other way round', () => {
  const g = goal({ name: 'Вес', start: '80', finish: '74–76', stages: [['2027-06-30', '78']] });
  near(planLine(g, '2027-12-31'), 76);
  const s = (v: number) => state({ results: results(g, ['2027-06-23', v], ['2027-06-30', v], ['2027-07-07', v]) });
  assert.equal(statusOf(g, s(77.8), '2027-07-07').kind, 'on');
  assert.equal(statusOf(g, s(79), '2027-07-07').kind, 'behind');
  assert.equal(statusOf(g, s(75.9), '2027-07-07').kind, 'done');
});

const lift = goal({ name: 'Присед', start: '60', finish: '80', stages: [['2027-03-31', '65'], ['2027-06-30', '70']] });

test('a stage is late a week after its date, weeks counted from the date', () => {
  const at = (d: Day) => statusOf(lift, state(), d);
  assert.equal(at('2027-03-31').kind, 'on');
  assert.equal(at('2027-04-06').kind, 'on');
  const late = at('2027-04-07');
  assert.ok(late.kind === 'behind' && 'weeks' in late && late.weeks === 1);
  const two = at('2027-04-14');
  assert.ok(two.kind === 'behind' && 'weeks' in two && two.weeks === 2 && two.stage.due === '2027-03-31');
});
test('a stage with a number closes by itself and stays closed', () => {
  const s = state({ results: results(lift, ['2027-03-01', 65], ['2027-03-20', 62.5]) });
  assert.deepEqual(stagesOf(lift, s, '2027-04-30').map((x) => x.closed), [true, false]);
  assert.equal(statusOf(lift, s, '2027-04-30').kind, 'on');
});
test('removing a wrong result opens the stage again', () => {
  assert.equal(statusOf(lift, state({ results: [] }), '2027-04-30').kind, 'behind');
});
test('a stage without a number is closed by hand', () => {
  const g = goal({ name: 'Клуб', stages: [['2027-03-31', 'первая встреча']] });
  assert.equal(statusOf(g, state(), '2027-04-10').kind, 'behind');
  g.stages[0]!.closed = '2027-04-09';
  assert.equal(statusOf(g, state(), '2027-04-10').kind, 'on');
});
test('the finish itself: reached, late, and without stages', () => {
  const g = goal({ name: 'Гитара', finish: '7', due: '2027-09-01' });
  assert.equal(statusOf(g, state(), '2027-09-07').kind, 'on');
  assert.equal(statusOf(g, state(), '2027-09-08').kind, 'behind');
  assert.equal(statusOf(g, state({ results: results(g, ['2027-09-05', 7]) }), '2027-12-01').kind, 'done');
  assert.equal(statusOf(goal({ name: 'Рисунок', finish: 'раз в месяц' }), state(), '2027-06-01').kind, 'none');
});
test('a reached finish is not spoiled by a later empty stage', () => {
  const g = goal({ name: 'Гитара', finish: '7', due: '2027-09-01', stages: [['2027-12-31', 'запас']] });
  assert.equal(statusOf(g, state({ results: results(g, ['2027-08-05', 7]) }), '2028-02-01').kind, 'done');
});

test('sleep is the average of the last 7 nights that were written down', () => {
  const g = goal({ name: 'Сон', finish: '8' });
  const s = state({ days: Array.from({ length: 10 }, (_, i) => day(addDays('2027-01-01', i), 5, { sleep: i === 8 ? null : i < 4 ? 2 : 7 + (i % 2) })) });
  near(averageOf(g, s, '2027-01-10'), (2 + 7 + 8 + 7 + 8 + 8) / 6);
  assert.equal(statusOf(g, s, '2027-01-10').kind, 'none');
  assert.equal(averageOf(g, state(), '2027-01-10'), null);
});
test('grades: average of the last three, no verdict from one mark', () => {
  const g = goal({ name: 'Химия', start: '3', finish: '4–5', rule: 'average' });
  const s = state({ results: results(g, ['2027-01-10', 2], ['2027-01-20', 4], ['2027-02-01', 5], ['2027-02-10', 3]) });
  near(averageOf(g, s, '2027-02-10'), 4);
  assert.equal(statusOf(g, s, '2027-02-10').kind, 'none');
});

test('even split', () => {
  const t = (a: string, b: string, today: Day, due: Day) => spread(parseValue(a), parseValue(b), today, due).map((s) => `${s.due.slice(5)} ${s.target.text}`);
  assert.deepEqual(t('60', '80', START, '2027-12-31'), ['03-31 65', '06-30 70', '09-30 75', '12-31 80']);
  assert.deepEqual(t('70', '73–75', START, '2027-12-31'), ['03-31 70,8', '06-30 71,5', '09-30 72,3', '12-31 73']);
  assert.deepEqual(t('80', '74–76', '2027-07-01', '2027-12-31'), ['09-30 78', '12-31 76']);
  assert.deepEqual(t('0', '6', START, '2027-09-01'), ['03-31 2', '06-30 4', '09-01 6']);
  assert.deepEqual(t('A1', '7', START, '2027-12-31'), []);
});
test('the split made at the end of December starts with March', () => {
  const s = spread(parseValue('60'), parseValue('80'), '2026-12-26', '2027-12-31');
  assert.deepEqual(s.map((x) => x.due), ['2027-03-31', '2027-06-30', '2027-09-30', '2027-12-31']);
});
test('size of one step', () => {
  const t = (a: string, b: string, rule: Goal['rule'] = 'stages') => stepFor(parseValue(a), parseValue(b), rule);
  assert.deepEqual([t('70', '74', 'line'), t('60', '70'), t('0', '5'), t('0', '2'), t('A1', '7'), t('0', '1000'), t('5', '5'), t('80', '70')], [0.1, 2.5, 1, 0.5, 0.5, 100, 0.1, 2.5]);
});
test('the number shown as current', () => {
  assert.equal(currentOf(lift, state(), START).text, '60');
  assert.equal(currentOf(lift, state({ results: results(lift, ['2027-01-05', 62.5], ['2027-01-03', 70]) }), '2027-01-06').text, '62,5');
});
test('a goal without a number is done when its stages are', () => {
  const g = goal({ name: 'Клуб', finish: 'своя команда', stages: [['2027-03-31', 'встреча']] });
  assert.equal(statusOf(g, state(), '2027-02-01').kind, 'on');
  g.stages[0]!.closed = '2027-02-01';
  assert.equal(statusOf(g, state(), '2027-05-01').kind, 'done');
});
test('moving late stages puts them ahead of today and inside the term', () => {
  const g = goal({ name: 'Присед', start: '60', finish: '80', stages: [['2027-01-31', '60'], ['2027-03-31', '65'], ['2027-06-30', '70'], ['2027-12-31', '80']] });
  const e = easier(g, state(), '2027-04-14')!;
  assert.equal(e.weeks, 4);
  assert.deepEqual(e.goal.stages.map((x) => x.due), ['2027-01-31', '2027-04-28', '2027-07-28', '2027-12-31']);
  assert.equal(statusOf(e.goal, state(), '2027-04-14').kind, 'on');
  assert.equal(easier(lift, state(), START), null);
});
test('a late finish moves too', () => {
  const g = goal({ name: 'Гитара', finish: '7', due: '2027-09-01' });
  const e = easier(g, state(), '2027-09-10')!;
  assert.equal(e.goal.due, '2027-09-22');
  assert.equal(statusOf(e.goal, state(), '2027-09-10').kind, 'on');
});
test('for weight the line starts again from the average', () => {
  const s = state({ results: results(weight, ['2027-03-10', 69], ['2027-03-17', 69], ['2027-03-24', 69.2]) });
  assert.equal(statusOf(weight, s, '2027-03-24').kind, 'behind');
  const e = easier(weight, s, '2027-03-24')!;
  assert.deepEqual([e.goal.base.date, e.goal.base.value.low], ['2027-03-24', 69.1]);
  assert.equal(statusOf(e.goal, s, '2027-03-24').kind, 'on');
});
