import { useState } from 'preact/hooks';
import { currentOf, direction, edge, parseValue, reached, resultsOf, stagesOf } from './domain/goal.ts';
import { newId, removeResult, saveGoal, saveResult } from './domain/records.ts';
import type { Day, Goal, Result, State } from './domain/types.ts';
import { targetText } from './goals.tsx';
import { today, update } from './state.ts';
import { byWhen, date, fullDate, num, stageOf, withUnit } from './text.ts';
import { Alert, Dot, Sheet } from './ui.tsx';

interface Draft {
  text: string;
  /** Stages without a number: id and whether it is reached. */
  marks: Record<string, boolean>;
}
/** What was typed and not saved waits here until the sheet is opened again. */
const drafts = new Map<string, Draft>();

const MAX = 1_000_000;

export function ResultSheet({ state, goal, edit, close }: { state: State; goal: Goal; edit?: Result; close: () => void }) {
  const day = today();
  const list = resultsOf(state, goal.id);
  const measured = goal.finish.low !== null;
  const [id, setId] = useState(edit?.id);
  const [saved, setSaved] = useState<number | 'stage' | null>(null);
  const [failed, setFailed] = useState(false);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);

  // The record this one is compared with: the one before it.
  const at = id ? list.findIndex((r) => r.id === id) : list.length;
  const before = list[at - 1];
  const start = edit ?? list.at(-1);
  const first = (): Draft => ({ text: start ? num(start.value, goal) : goal.start.low !== null && goal.rule !== 'average' ? num(goal.start.low, goal) : '', marks: {} });
  const key = edit?.id ?? goal.id;
  const [draft, setDraft] = useState<Draft>(() => drafts.get(key) ?? first());
  const change = (d: Partial<Draft>) => {
    const next = { ...draft, ...d };
    drafts.set(key, next);
    setDraft(next);
    setFailed(false);
  };

  const parsed = parseValue(draft.text);
  const value = parsed.low !== null && parsed.low === parsed.high && Math.abs(parsed.low) < MAX ? parsed.low : null;
  const press = (by: number) => {
    const from = value ?? goal.finish.low ?? 0;
    change({ text: num(Math.max(0, value === null ? from : Math.round((from + by) * 100) / 100), goal) });
  };

  const worded = edit ? [] : stagesOf(goal, state, day).filter((x) => x.stage.target.low === null);
  const nextOne = worded.find((x) => !x.closed);
  const lastOne = worded.filter((x) => x.closed).at(-1);
  const isOn = (x: (typeof worded)[number]) => draft.marks[x.stage.id] ?? x.closed;
  const moved = worded.filter((x) => isOn(x) !== x.closed);
  const same = !id && value === (start ? start.value : goal.start.low);
  const ready = (measured && value !== null) || moved.length > 0;

  const save = async () => {
    if (busy) return;
    setBusy(true);
    // Only a stage was marked: the same number is not written twice.
    const write = measured && value !== null && !(same && moved.length > 0);
    const rid = id ?? newId();
    const ok = await update((s, t) => {
      let next = s;
      if (write) next = saveResult(next, { id: rid, goalId: goal.id, date: id ? (list[at]?.date ?? t) : t, value });
      if (moved.length) {
        const g = next.goals.find((x) => x.id === goal.id)!;
        const closed = (sid: string, was: Day | null) => (moved.some((m) => m.stage.id === sid) ? (was ? null : t) : was);
        next = saveGoal(next, { ...g, stages: g.stages.map((x) => ({ ...x, closed: closed(x.id, x.closed) })) }, t);
      }
      return next;
    });
    setBusy(false);
    if (!ok) return setFailed(true);
    drafts.delete(key);
    setDraft({ text: draft.text, marks: {} });
    if (write) setId(rid);
    setSaved(write ? value : 'stage');
  };

  const remove = async () => {
    if (!sure) return setSure(true);
    if (!(await update((s) => removeResult(s, id!)))) return setFailed(true);
    drafts.delete(key);
    close();
  };

  const dir = direction(goal);
  const target = edge(goal.finish, dir);
  const unit = (n: number) => withUnit(num(n, goal), goal.unit);

  if (saved !== null) {
    const now = saved === 'stage' ? currentOf(goal, state, day).low : saved;
    const stages = stagesOf(goal, state, day);
    const open = stages.find((x) => !x.closed);
    const stageTarget = open && edge(open.stage.target, dir);
    const left = (to: number) => unit(Math.round(Math.abs(to - now!) * 100) / 100);
    return (
      <Sheet title={saved === 'stage' ? 'Этап отмечен' : `${unit(saved)} записано`} sub={goal.name} close={close}>
        <div class="saved" role="status">
          <Dot />
          <span class="sr">Сохранено</span>
        </div>
        <div class="rows">
          {goal.rule !== 'average' && target !== null && now !== null && (
            <p>
              <span>До финиша</span>
              <span>{reached(now, goal.finish, dir) ? 'дошли' : left(target)}</span>
            </p>
          )}
          {open && (
            <p>
              <span>Этап {stageOf(open.stage.due)}</span>
              <span>{typeof stageTarget === 'number' && now !== null ? `ещё ${left(stageTarget)}` : targetText(open, goal)}</span>
            </p>
          )}
          {!open && stages.length > 0 && (
            <p>
              <span>Этапы</span>
              <span>все взяты</span>
            </p>
          )}
        </div>
        <button type="button" class="main" onClick={close}>
          Готово
        </button>
        {id && (
          <button type="button" class="second" onClick={() => setSaved(null)}>
            Исправить
          </button>
        )}
      </Sheet>
    );
  }

  const step = goal.step;
  const steps = goal.rule === 'line' ? [-0.5, -0.1, 0.1, 0.5] : [-step, step];
  const d = before && value !== null ? Math.round((value - before.value) * 100) / 100 : null;
  const diff = value === null ? (draft.text.trim() ? 'Нужно одно число' : 'Впиши число') : d === null ? 'Первая запись' : d === 0 ? 'Как в прошлый раз' : `С прошлого раза ${d > 0 ? '+' : '−'}${unit(Math.abs(d))}`;

  return (
    <Sheet title={edit ? `${goal.name}: запись` : goal.rule === 'line' ? 'Вес сегодня' : goal.name} sub={edit ? date(edit.date) : fullDate(day)} close={close}>
      {measured && (
        <>
          <label class="big">
            <span class="sr">Результат{goal.unit && `, ${goal.unit}`}</span>
            <input
              type="text"
              inputMode={goal.finish.text.includes(':') ? 'text' : 'decimal'}
              autocomplete="off"
              enterkeyhint="done"
              maxLength={7}
              placeholder="0"
              value={draft.text}
              style={{ width: `${Math.max(1.4, draft.text.length * 0.56 + 0.3)}em` }}
              onInput={(e) => change({ text: e.currentTarget.value })}
              onFocus={(e) => e.currentTarget.select()}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
            {goal.unit && <span aria-hidden="true">{goal.unit}</span>}
          </label>
          <p class="diff" aria-live="polite">
            {diff}
          </p>
          <div class="steps" style={{ '--n': steps.length }}>
            {steps.map((s) => (
              <button type="button" key={s} onClick={() => press(s)}>
                {s < 0 ? '−' : '+'}
                {String(Math.abs(s)).replace('.', ',')}
              </button>
            ))}
          </div>
          {goal.rule === 'line' && <p class="calm">Скачки за неделю это нормально</p>}
        </>
      )}
      {[lastOne, nextOne].map(
        (x) =>
          x && (
            <button
              type="button"
              class="act"
              key={x.stage.id}
              aria-pressed={isOn(x)}
              onClick={() => change({ marks: { ...draft.marks, [x.stage.id]: !isOn(x) } })}
            >
              <span>
                <b>{x.stage.target.text}</b>
                <small>этап к {byWhen(x.stage.due)}</small>
              </span>
              <Dot />
            </button>
          ),
      )}
      {failed && <Alert>Не сохранилось. {measured ? 'Число осталось' : 'Отметка осталась'} на экране, попробуй ещё раз.</Alert>}
      {ready ? (
        <button type="button" class="main" onClick={save}>
          {measured && value !== null && !(same && moved.length) ? `Записать ${unit(value)}` : 'Записать'}
        </button>
      ) : (
        <p class="instead">{measured ? 'Впиши число' : 'Отметь этап, если он взят'}</p>
      )}
      {edit && (
        <button type="button" class="second" onClick={remove}>
          {sure ? 'Точно удалить' : 'Удалить запись'}
        </button>
      )}
    </Sheet>
  );
}
