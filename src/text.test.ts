import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseValue } from './domain/goal.ts';
import { byWhen, date, fieldName, fullDate, num, plural, show, stageName, stageOf, withUnit, yearFact } from './text.ts';

const like = (t: string) => ({ finish: parseValue(t) });
test('dates in words', () => {
  assert.equal(date('2027-01-06'), '6 января');
  assert.equal(fullDate('2027-01-10'), 'Воскресенье, 10 января');
  assert.equal(show(parseValue('3 книги'), like('5')), '3 книги');
  assert.deepEqual(['2027-03-31', '2027-09-01', '2027-02-28'].map(byWhen), ['марту', '1 сентября', 'февралю']);
  assert.deepEqual(['2027-03-31', '2027-09-01'].map(stageName), ['Март', '1 сентября']);
  assert.deepEqual(['2027-03-31', '2027-09-01'].map(stageOf), ['марта', 'на 1 сентября']);
  assert.deepEqual([fieldName('2027-03-31', '2027'), fieldName('2028-03-31', '2027')], ['К концу марта', 'К концу марта 2028']);
});
test('the year', () => {
  assert.equal(yearFact('2026-12-26'), 'До 2027 года 6 дней');
  assert.equal(yearFact('2026-12-31'), 'До 2027 года 1 день');
  assert.equal(yearFact('2027-01-06'), 'Неделя 1 из 52');
});
test('counting', () => {
  assert.deepEqual([1, 2, 5, 11, 12, 21, 22, 112].map((n) => plural(n, 'цель', 'цели', 'целей')), ['1 цель', '2 цели', '5 целей', '11 целей', '12 целей', '21 цель', '22 цели', '112 целей']);
});
test('numbers follow the finish', () => {
  assert.equal(num(69.4, like('71–74')), '69,4');
  assert.equal(num(6, like('8.0')), '6.0');
  assert.equal(num(6.5, like('8.0')), '6.5');
  assert.equal(num(7.3333, like('8:00')), '7:20');
  assert.equal(num(7.999, like('8:00')), '8:00');
  assert.equal(num(0.1 + 0.2, like('5')), '0,3');
  assert.deepEqual([show(parseValue('A1–A2'), like('8.0')), show(parseValue(''), like('5')), show(parseValue('71–74'), like('71–74'))], ['A1–A2', 'нет', '71–74']);
  assert.deepEqual([withUnit('A1–A2', 'балл'), withUnit('5', 'кг'), withUnit('71–74', 'кг')], ['A1–A2', '5 кг', '71–74 кг']);
  assert.deepEqual([withUnit('69', 'кг'), withUnit('черновик', 'кг'), withUnit('69', '')], ['69 кг', 'черновик', '69']);
});
