import { addDays, daysBetween, week, weekday } from './domain/dates.ts';
import type { Area, Day, Goal, Value } from './domain/types.ts';

const OF = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const TO = ['январю', 'февралю', 'марту', 'апрелю', 'маю', 'июню', 'июлю', 'августу', 'сентябрю', 'октябрю', 'ноябрю', 'декабрю'];
const IS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

export const AREAS: Record<Area, string> = { body: 'Тело', business: 'Бизнес', study: 'Учёба', other: 'Другое' };

const month = (d: Day) => +d.slice(5, 7) - 1;
const isMonthEnd = (d: Day) => addDays(d, 1).endsWith('-01');

/** 6 января */
export const date = (d: Day): string => `${+d.slice(8)} ${OF[month(d)]}`;
/** «марту» for the end of a month, «1 сентября» for any other day. Goes after «к». */
export const byWhen = (d: Day): string => (isMonthEnd(d) ? TO[month(d)]! : date(d));
/** «Март» or «1 сентября». */
export const stageName = (d: Day): string => (isMonthEnd(d) ? IS[month(d)]! : date(d));
/** «марта» or «на 1 сентября»: goes after «Этап». */
export const stageOf = (d: Day): string => (isMonthEnd(d) ? OF[month(d)]! : `на ${date(d)}`);
/** «К концу марта» or «К 1 сентября», with the year when it is not the usual one. */
export const fieldName = (d: Day, year: string): string =>
  (isMonthEnd(d) ? `К концу ${OF[month(d)]}` : `К ${date(d)}`) + (d.startsWith(year) ? '' : ` ${d.slice(0, 4)}`);

export function plural(n: number, one: string, few: string, many: string): string {
  const t = Math.abs(n) % 100;
  const u = t % 10;
  const w = t > 10 && t < 20 ? many : u === 1 ? one : u > 1 && u < 5 ? few : many;
  return `${n} ${w}`;
}

export const YEAR = 2027;

const DAYS = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
/** «Воскресенье, 10 января» */
export const fullDate = (d: Day): string => `${DAYS[weekday(d)]}, ${date(d)}`;

/** «Неделя 1 из 52», and before the year begins how long is left. */
export function yearFact(today: Day): string {
  const left = daysBetween(today, `${YEAR}-01-01`);
  if (left > 0) return `До ${YEAR} года ${plural(left, 'день', 'дня', 'дней')}`;
  const w = week(today);
  return `Неделя ${w.number} из ${w.of}`;
}

/** Numbers look the way the finish was written: 8.0 with a point, 7:30 as time, the rest with a comma. */
export function num(n: number, goal: Pick<Goal, 'finish'>): string {
  const like = goal.finish.text;
  if (like.includes(':')) {
    const m = Math.round(n * 60);
    return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  }
  const r = Math.round(n * 100) / 100;
  const point = /\d\.(\d)/.test(like);
  if (point) return Number.isInteger(r) ? r.toFixed(1) : String(r);
  return String(r).replace('.', ',');
}

/** A value as it is shown: typed ranges and words stay, plain numbers follow the goal. */
export const show = (v: Value, goal: Pick<Goal, 'finish'>): string =>
  v.text === '' ? 'нет' : v.low !== null && /^[\d.,:]+$/.test(v.text) ? num(v.low, goal) : v.text;

export const withUnit = (text: string, unit: string): string => (unit && /^\d(.*\d)?$/.test(text) ? `${text} ${unit}` : text);
