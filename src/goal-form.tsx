import { useState } from 'preact/hooks';
import { daysBetween, isDay } from './domain/dates.ts';
import { currentOf, parseValue, resultsOf, ruleFor, spread, stageDates, stepFor } from './domain/goal.ts';
import { hideGoal, newId, saveGoal, saveResult } from './domain/records.ts';
import type { Area, Day, Goal, Stage, State } from './domain/types.ts';
import { back, go, today, update } from './state.ts';
import { AREAS, fieldName, YEAR } from './text.ts';
import { keepForever } from './store.ts';
import { Alert, Cap, Header, PillButton } from './ui.tsx';

interface Form {
  area: Area;
  name: string;
  from: string;
  to: string;
  unit: string;
  due: string;
  /** By date, so that moving the finish does not mix them up. */
  stages: Record<Day, string>;
}

const blank = (): Form => ({ area: 'body', name: '', from: '', to: '', unit: '', due: `${YEAR}-12-31`, stages: {} });
/** A goal that was begun and not saved is still there after going back. */
let unsaved: Form | null = null;

const ALL_AREAS = Object.keys(AREAS) as Area[];

function Field(p: { label: string; value: string; set: (v: string) => void; hint?: string; max?: number; date?: boolean }) {
  return (
    <label class="field">
      <span>{p.label}</span>
      {p.date ? (
        <input type="date" value={p.value} onInput={(e) => p.set(e.currentTarget.value)} />
      ) : (
        <input type="text" autocomplete="off" maxLength={p.max ?? 14} placeholder={p.hint} value={p.value} onInput={(e) => p.set(e.currentTarget.value)} />
      )}
    </label>
  );
}

export function GoalForm({ state, goal }: { state: State; goal?: Goal }) {
  const day = today();
  const now = goal ? currentOf(goal, state, day) : null;
  const [initial] = useState<Form>(() =>
    goal
      ? {
          area: goal.area,
          name: goal.name,
          from: now!.text,
          to: goal.finish.text,
          unit: goal.unit,
          due: goal.due,
          stages: Object.fromEntries(goal.stages.map((s) => [s.due, s.target.text])),
        }
      : blank(),
  );
  const [form, setForm] = useState<Form>(goal ? initial : (unsaved ?? initial));
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState('');
  const set = (x: Partial<Form>) => {
    const next = { ...form, ...x };
    if (!goal) unsaved = next;
    setForm(next);
    setFailed(false);
    setNote('');
  };

  const dueOk = isDay(form.due) && form.due > day;
  const need = !form.name.trim() || !form.to.trim() ? 'Впиши название и финиш' : !isDay(form.due) ? 'Выбери срок' : !dueOk ? 'Этот срок уже прошёл' : '';
  // The dates the goal already has, and the quarters that are left where there is no stage nearby.
  const own = Object.keys(form.stages).filter((d) => (dueOk && d <= form.due) || goal?.stages.some((s) => s.due === d));
  const free = (dueOk ? stageDates(day, form.due) : []).slice(0, 4).filter((d) => !own.some((o) => Math.abs(daysBetween(o, d)) < 45));
  const dates = [...own, ...free].sort();
  const typed = Object.entries(form.stages).filter(([d, t]) => dates.includes(d) && t.trim());

  const share = () => {
    const parts = dueOk ? spread(parseValue(form.from), parseValue(form.to), day, form.due).slice(0, 4) : [];
    // Stages already taken stay, the rest of the way is cut anew.
    const taken = goal?.stages.filter((s) => s.closed).map((s) => [s.due, form.stages[s.due] ?? '']) ?? [];
    if (parts.length) return set({ stages: Object.fromEntries([...taken, ...parts.map((s) => [s.due, s.target.text])]) });
    setNote(!dueOk ? 'Сначала выбери срок' : parseValue(form.from).low === null || parseValue(form.to).low === null ? 'Нужны числа в полях «Сейчас» и «Финиш»' : 'До срока слишком мало времени для этапов');
  };

  const save = async () => {
    const id = goal?.id ?? newId();
    const ok = await update((s, t) => {
      const old = goal && s.goals.find((g) => g.id === goal.id);
      const from = parseValue(form.from);
      const finish = parseValue(form.to);
      const stages: Stage[] = typed
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([due, text]) => {
          const was = old?.stages.find((x) => x.due === due);
          const target = parseValue(text);
          return was && was.target.text === target.text ? was : { id: newId(), due, target, closed: null };
        });
      const kind = ruleFor(form.name);
      if (!old) {
        const fresh: Goal = {
          id, area: form.area, name: form.name.trim(), unit: form.unit.trim(), start: from, finish, due: form.due, base: { date: t, value: from },
          ...kind, step: stepFor(from, finish, kind.rule), note: '', stages, removed: null,
        };
        return saveGoal(s, fresh, t);
      }
      const plan = form.from !== initial.from || form.to !== initial.to || form.due !== initial.due || JSON.stringify(stages) !== JSON.stringify(old.stages);
      // A new name changes the rule only when it means another kind of goal.
      const before = ruleFor(old.name);
      const rule = kind.rule === before.rule ? { rule: old.rule, source: old.source } : kind;
      const hasResults = resultsOf(s, id).length > 0;
      const start = !hasResults && form.from !== initial.from ? from : old.start;
      const next: Goal = {
        ...old, area: form.area, name: form.name.trim(), unit: form.unit.trim(), start, finish, due: form.due, stages, ...rule,
        base: plan ? { date: t, value: from } : old.base,
        step: form.to !== initial.to ? stepFor(start, finish, rule.rule) : old.step,
      };
      const out = saveGoal(s, next, t);
      // Another number in «Сейчас» is one more result, the old ones stay.
      return hasResults && form.from !== initial.from && from.low !== null && rule.rule !== 'average'
        ? saveResult(out, { id: newId(), goalId: id, date: t, value: from.low })
        : out;
    });
    if (!ok) return setFailed(true);
    if (goal) return back(`goal/${id}`);
    unsaved = null;
    void keepForever();
    go(`goal/${id}`, true);
  };

  const hide = async () => {
    if (await update((s, t) => hideGoal(s, goal!.id, t))) go('goals', true);
    else setFailed(true);
  };

  const place = goal ? { label: 'Цель', go: () => back(`goal/${goal.id}`) } : { label: 'Цели', go: () => back('goals') };
  const cta = need ? (
    <p class="instead" role="status">
      {need}
    </p>
  ) : (
    <button type="button" class="main first" onClick={save}>
      {goal ? 'Сохранить' : 'Поставить цель'}
    </button>
  );

  return (
    <main class="form">
      <Header back={place} lines={goal ? ['Меняем цель.', 'Записи останутся.'] : ['Новая цель.', 'Число и срок.']} facts={[goal ? 'Новый план считается с сегодня' : 'Финиш можно диапазоном: 71–74']} />
      <section class="card">
        <div class="chips" role="group" aria-label="Направление">
          {ALL_AREAS.map((a) => (
            <button type="button" key={a} aria-pressed={form.area === a} onClick={() => set({ area: a })}>
              {AREAS[a]}
            </button>
          ))}
        </div>
        <Field label="Название" value={form.name} set={(name) => set({ name })} hint="Например, вес" max={32} />
        <div class="cols three-cols">
          <Field label="Сейчас" value={form.from} set={(from) => set({ from })} hint="число" />
          <Field label="Финиш" value={form.to} set={(to) => set({ to })} hint="число" />
          <Field label="Единица" value={form.unit} set={(unit) => set({ unit })} hint="кг, ч" max={10} />
        </div>
        <Field label="Срок" value={form.due} set={(due) => set({ due })} date />
      </section>
      {dates.length > 0 && (
        <section class="card">
          <Cap title="Этапы">
            <PillButton onClick={share}>Разложить поровну</PillButton>
          </Cap>
          <div class="cols two-cols">
            {dates.map((d) => (
              <Field key={d} label={fieldName(d, String(YEAR))} value={form.stages[d] ?? ''} set={(t) => set({ stages: { ...form.stages, [d]: t } })} hint="можно пусто" max={24} />
            ))}
          </div>
          {note && (
            <p class="note" role="status">
              {note}
            </p>
          )}
        </section>
      )}
      {failed && <Alert>Не сохранилось. Всё осталось на экране, попробуй ещё раз.</Alert>}
      {goal ? (
        <div class="pair">
          <button type="button" class="second solid" onClick={hide}>
            Убрать цель
          </button>
          {cta}
        </div>
      ) : (
        cta
      )}
    </main>
  );
}

