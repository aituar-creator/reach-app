import { useState } from 'preact/hooks';
import { averageOf, currentOf, direction, easier, edge, planLine, resultsOf, stagesOf, statusOf, type StageView, type Status } from './domain/goal.ts';
import { hideGoal, saveGoal } from './domain/records.ts';
import type { Area, Goal, Result, State } from './domain/types.ts';
import { ResultSheet } from './result.tsx';
import { back, go, today, update } from './state.ts';
import { byWhen, date, num, plural, show, stageName, withUnit, YEAR, yearFact } from './text.ts';
import { Alert, Cap, Header, Icon, Pill, PillButton, type IconName } from './ui.tsx';

export const targetText = (v: StageView, goal: Goal): string => withUnit(show(v.stage.target, goal), goal.unit);

/** «К марту 63 кг»: the first stage that is not reached yet. */
function nextText(goal: Goal, stages: StageView[]): string {
  const next = stages.find((x) => !x.closed);
  if (next) return `К ${byWhen(next.stage.due)} ${targetText(next, goal)}`;
  return stages.length ? 'Все этапы взяты' : `Срок ${date(goal.due)}`;
}

function StatusPill({ status, goal }: { status: Status; goal: Goal }) {
  if (status.kind === 'on') return <Pill icon="check">По графику</Pill>;
  if (status.kind === 'done') return <Pill icon="check">Готово</Pill>;
  if (status.kind === 'none') return goal.rule === 'average' ? <Pill>Среднее</Pill> : null;
  return (
    <Pill icon="clock">
      Отстаёшь на {'gap' in status ? withUnit(num(Math.round(status.gap * 10) / 10, goal), goal.unit) : plural(status.weeks, 'неделю', 'недели', 'недель')}
    </Pill>
  );
}

const TOP: Area[] = ['body', 'business', 'study'];
/** Body, business and study stand side by side: the first goal of each is on top. */
export function split(goals: Goal[]): { top: Goal[]; rest: Goal[]; hidden: Goal[] } {
  const live = goals.filter((g) => !g.removed);
  const top = TOP.map((a) => live.find((g) => g.area === a)).filter((g): g is Goal => !!g);
  return { top, rest: live.filter((g) => !top.includes(g)), hidden: goals.filter((g) => g.removed) };
}

const LINES: Record<number, [string, string]> = {
  0: ['Твои цели.', 'Каждая со своим сроком.'],
  1: ['Одна главная цель.', 'Остальные рядом.'],
  2: ['Две главные цели.', 'Они идут наравне.'],
  3: ['Три главные цели.', 'Они идут наравне.'],
};

const iconOf = (g: Goal): IconName => (g.source === 'sleep' ? 'sleep' : g.area);

const inSafari =
  /iPhone|iPad/.test(navigator.userAgent) &&
  !matchMedia('(display-mode: standalone)').matches &&
  (navigator as { standalone?: boolean }).standalone !== true;

const IconHint = () => (
  <section class="card">
    <Cap title="Сначала иконка">
      <Pill>Safari</Pill>
    </Cap>
    <p class="note">
      Открой меню страницы и нажми «Поделиться», «Показать больше», «Добавить на экран „Домой“». Цели из Safari в
      приложение с иконки не переходят.
    </p>
  </section>
);

export function GoalList({ state }: { state: State }) {
  const day = today();
  const { top, rest, hidden } = split(state.goals);
  const [failed, setFailed] = useState(false);
  const count = top.length + rest.length;

  if (!count && !hidden.length)
    return (
      <main>
        <Header over={`Цели · ${YEAR} год`} lines={['Целей пока нет.', 'Начни с одной.']} facts={[yearFact(day)]} />
        {inSafari && <IconHint />}
        <section class="card">
          <Cap title="Что понадобится" />
          <p class="plain">Название, где ты сейчас, финиш и срок. Этапы можно добавить потом.</p>
          <button type="button" class="main" onClick={() => go('new')}>
            Поставить первую цель
          </button>
        </section>
      </main>
    );

  return (
    <main>
      <Header
        over={`Цели · ${YEAR} год`}
        lines={count ? (top.length === 1 && !rest.length ? ['Одна главная цель.', 'Можно добавить ещё.'] : LINES[top.length]!) : ['Все цели убраны.', 'Их можно вернуть.']}
        facts={[plural(count, 'цель', 'цели', 'целей'), yearFact(day)]}
      />
      {inSafari && <IconHint />}
      {top.map((g) => {
        const stages = stagesOf(g, state, day);
        return (
          <button type="button" class="card goal" key={g.id} onClick={() => go(`goal/${g.id}`)}>
            <Cap title={g.name}>
              <StatusPill status={statusOf(g, state, day)} goal={g} />
            </Cap>
            <span class="way">
              {show(currentOf(g, state, day), g)}
              <i aria-label="до">→</i>
              {show(g.finish, g)}
              {g.unit && <small>{g.unit}</small>}
            </span>
            <span class="under">
              <span>{nextText(g, stages)}</span>
              {g.note && <span>{g.note}</span>}
            </span>
          </button>
        );
      })}
      <section class="card list">
        <Cap title={top.length && rest.length ? 'Остальные цели' : rest.length ? 'Цели' : 'Ещё цели'}>
          <PillButton onClick={() => go('new')}>Новая цель</PillButton>
        </Cap>
        {rest.map((g) => {
          const status = statusOf(g, state, day);
          return (
            <button type="button" class="line" key={g.id} onClick={() => go(`goal/${g.id}`)}>
              <span class="tile">
                <Icon name={iconOf(g)} size={19} />
              </span>
              <span class="grow">
                <b>{g.name}</b>
                <small>
                  {status.kind === 'behind' ? 'Отстаёшь: ' : ''}
                  {g.note && !g.stages.length ? g.note : nextText(g, stagesOf(g, state, day)).replace(/^./, (c) => (status.kind === 'behind' ? c.toLowerCase() : c))}
                </small>
              </span>
              <span class="value">
                {show(currentOf(g, state, day), g)} → {withUnit(show(g.finish, g), g.unit)}
              </span>
            </button>
          );
        })}
        {!rest.length && <p class="note">Тело, бизнес и учёба стоят сверху. Всё остальное появится здесь.</p>}
      </section>
      {hidden.length > 0 && (
        <section class="card list">
          <Cap title="Убранные" />
          {hidden.map((g) => (
            <div class="line" key={g.id}>
              <span class="grow">
                <b>{g.name}</b>
                <small>Записи сохранились</small>
              </span>
              <PillButton onClick={() => void update((s, t) => hideGoal(s, g.id, t, false)).then((ok) => setFailed(!ok))}>
                Вернуть<span class="sr"> цель {g.name}</span>
              </PillButton>
            </div>
          ))}
          {failed && <Alert>Не сохранилось. Попробуй ещё раз.</Alert>}
        </section>
      )}
    </main>
  );
}

function Way({ goal, state }: { goal: Goal; state: State }) {
  const day = today();
  const dir = direction(goal);
  const now = currentOf(goal, state, day).low;
  const from = goal.start.low;
  const near = edge(goal.finish, dir);
  const far = dir === 1 ? goal.finish.high : goal.finish.low;
  if (now === null || from === null || near === null || far === null || far === from) return null;
  const at = (n: number) => Math.min(100, Math.max(0, ((n - from) / (far - from)) * 100));
  const plan = goal.rule === 'average' ? null : planLine(goal, day);
  const behind = statusOf(goal, state, day).kind === 'behind' && plan !== null && at(plan) > at(now);
  return (
    <div class="bar" aria-hidden="true">
      {near !== far && <span class="range" style={{ left: `${at(near)}%` }} />}
      {behind && <span class="gap" style={{ left: `${at(now)}%`, width: `${at(plan) - at(now)}%` }} />}
      <span class="fact" style={{ width: `${at(now)}%` }} />
      {plan !== null && <span class="plan" style={{ left: `min(${at(plan)}%, 100% - 2px)` }} />}
    </div>
  );
}

function Stages({ goal, stages }: { goal: Goal; stages: StageView[] }) {
  const current = stages.find((x) => !x.closed);
  return (
    <section class="card">
      <Cap title="Этапы">
        <Pill>{stages.length ? nextText(goal, stages) : 'Не заданы'}</Pill>
      </Cap>
      {stages.length ? (
        <ul class="stages" style={{ '--n': Math.min(4, Math.max(2, stages.length)) }}>
          {stages.map((x) => {
            const kind = x.closed ? 'took' : x.weeksLate ? 'late' : x === current ? 'now' : '';
            return (
              <li key={x.stage.id} class={kind}>
                <b>
                  {stageName(x.stage.due)}
                  {x.closed && <Icon name="check" size={14} />}
                </b>
                <small>{targetText(x, goal)}</small>
                <span class="sr">{x.closed ? 'взят' : x.weeksLate ? 'срок прошёл' : x === current ? 'сейчас' : 'впереди'}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p class="note">Проверять цель можно и без них. Добавь, когда будет ясно.</p>
      )}
    </section>
  );
}

const SHORT = 5;

export function GoalPage({ state, goal }: { state: State; goal: Goal }) {
  const day = today();
  const status = statusOf(goal, state, day);
  const stages = stagesOf(goal, state, day);
  const now = currentOf(goal, state, day);
  const list = resultsOf(state, goal.id);
  const [sheet, setSheet] = useState<{ edit?: Result } | null>(null);
  const [all, setAll] = useState(false);
  const [failed, setFailed] = useState(false);
  const nights = goal.source === 'sleep' ? averageOf(goal, state, day) : null;
  const way = easier(goal, state, day);
  const measured = goal.finish.low !== null;
  const canAdd = goal.source === 'results' && (measured || stages.some((x) => x.stage.target.low === null));

  const second =
    status.kind === 'behind' ? 'Это можно догнать.' : status.kind === 'done' ? 'Финиш взят.' : stages.some((x) => !x.closed) ? `${nextText(goal, stages)}.` : `Нужно ${withUnit(show(goal.finish, goal), goal.unit)}.`;

  // What changed since the start, or what exactly is late.
  let fact = '';
  let aside = goal.note;
  if (status.kind === 'behind' && 'gap' in status) {
    fact = `Среднее за три раза ${withUnit(num(Math.round(status.average * 10) / 10, goal), goal.unit)}`;
    aside = `план ${num(Math.round(status.plan * 10) / 10, goal)}`;
  } else if (status.kind === 'behind') {
    fact = `Ещё нет: ${withUnit(show(status.stage.target, goal), goal.unit)}`;
    aside = `план был к ${date(status.stage.due)}`;
  } else if (goal.rule === 'average') fact = goal.source === 'sleep' ? (nights === null ? 'Пока нет ни одной ночи' : 'Среднее за 7 ночей') : list.length ? 'Среднее трёх последних' : 'Записей пока нет';
  else if (!list.length) fact = measured ? 'Записей пока нет' : '';
  else if (now.low !== null && goal.start.low !== null) {
    const d = Math.round((now.low - goal.start.low) * 100) / 100;
    fact = d === 0 ? 'Пока как на старте' : `${d > 0 ? '+' : '−'}${withUnit(num(Math.abs(d), goal), goal.unit)} от старта`;
  }

  const shown = [...list].reverse().slice(0, all ? undefined : SHORT);
  return (
    <>
      <main>
        <Header back={{ label: 'Цели', go: () => back('goals') }} lines={[measured ? `${goal.name}: ${withUnit(show(now, goal), goal.unit)}.` : `${goal.name}.`, second]} facts={[date(day), yearFact(day)]} />
        <section class="card">
          <Cap title={goal.name}>
            <StatusPill status={status} goal={goal} />
          </Cap>
          {measured ? (
            <div class="three">
              <p>
                <small>Старт</small>
                <span>{show(goal.start, goal)}</span>
              </p>
              <p>
                <small>Сейчас</small>
                <strong class={show(now, goal).length > 5 ? 'long' : ''}>{show(now, goal)}</strong>
                {goal.unit && /^\d/.test(show(now, goal)) && <em> {goal.unit}</em>}
              </p>
              <p>
                <small>Финиш</small>
                <span>{show(goal.finish, goal)}</span>
              </p>
            </div>
          ) : (
            <p class="plain">Финиш: {goal.finish.text}</p>
          )}
          <Way goal={goal} state={state} />
          {(fact || aside) && (
            <p class="facts">
              <span>{fact}</span>
              <span>{aside}</span>
            </p>
          )}
        </section>

        {way && (
          <section class="card">
            <Cap title="Что делаем" />
            <p class="note">
              {way.weeks
                ? `Этапы станут на ${plural(way.weeks, 'неделю', 'недели', 'недель')} позже. Записи останутся.`
                : `Новый план пойдёт от ${withUnit(show(way.goal.base.value, goal), goal.unit)} к тому же финишу.`}
            </p>
            <button type="button" class="second" onClick={() => void update((s, t) => saveGoal(s, way.goal, t)).then((ok) => setFailed(!ok))}>
              {way.weeks ? 'Сдвинуть этапы' : 'Пересчитать план с сегодня'}
            </button>
            {failed && <Alert>Не сохранилось. Попробуй ещё раз.</Alert>}
          </section>
        )}

        <Stages goal={goal} stages={stages} />

        {goal.source === 'results' && measured && (
          <section class="card list">
            <Cap title="Записи">{list.length > SHORT && <PillButton onClick={() => setAll(!all)}>{all ? 'Свернуть' : `Все ${list.length}`}</PillButton>}</Cap>
            {shown.map((r) => (
              <button type="button" class="line rec" key={r.id} onClick={() => setSheet({ edit: r })}>
                <span class="grow dim">{date(r.date)}</span>
                <span class="value">{withUnit(num(r.value, goal), goal.unit)}</span>
                <Icon name="next" size={16} />
                <span class="sr">Исправить</span>
              </button>
            ))}
            <p class="line rec">
              <span class="grow dim">Старт</span>
              <span class="value">{withUnit(show(goal.start, goal), goal.unit)}</span>
            </p>
          </section>
        )}

        <section class="card">
          {canAdd ? (
            <button type="button" class="main first" onClick={() => setSheet({})}>
              {!measured ? 'Отметить этап' : goal.rule === 'line' ? 'Вписать вес' : 'Вписать результат'}
            </button>
          ) : (
            <p class="instead">{goal.source === 'sleep' ? 'Считается из утренней отметки' : 'Добавь этапы, чтобы отмечать путь'}</p>
          )}
          <button type="button" class="second" onClick={() => go(`edit/${goal.id}`)}>
            Изменить цель
          </button>
        </section>
      </main>
      {sheet && <ResultSheet state={state} goal={goal} edit={sheet.edit} close={() => setSheet(null)} />}
    </>
  );
}

