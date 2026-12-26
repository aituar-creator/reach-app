import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { GoalForm } from './goal-form.tsx';
import { GoalList, GoalPage } from './goals.tsx';
import { go, load, useData, useRoute } from './state.ts';
import './styles.css';
import { Header, Icon, type IconName } from './ui.tsx';
import { keepFresh } from './version.ts';

const TABS: [string, string, IconName][] = [
  ['today', 'Сегодня', 'today'],
  ['goals', 'Цели', 'goals'],
  ['year', 'Год', 'year'],
];

const Later = ({ over, lines, text }: { over: string; lines: [string, string]; text: string }) => (
  <main>
    <Header over={over} lines={lines} />
    <section class="card">
      <p class="plain">{text}</p>
      <button type="button" class="main" onClick={() => go('goals')}>
        Открыть цели
      </button>
    </section>
  </main>
);

function Screen({ route }: { route: string[] }) {
  const state = useData();
  const [page = 'goals', id] = route;
  if (!state) return null;
  const goal = state.goals.find((g) => g.id === id && !g.removed);
  if (page === 'today') return <Later over="Сегодня" lines={['Плана дня пока нет.', 'Он скоро появится.']} text="Здесь будут утро, действия на день и вечер. Сейчас работают цели." />;
  if (page === 'year') return <Later over="Год" lines={['Года пока нет.', 'Он соберётся из дней.']} text="Здесь будет по квадратику на каждый день." />;
  if (page === 'new') return <GoalForm key="new" state={state} />;
  if (page === 'goal' && goal) return <GoalPage key={goal.id} state={state} goal={goal} />;
  if (page === 'edit' && goal) return <GoalForm key={`edit-${goal.id}`} state={state} goal={goal} />;
  return <GoalList state={state} />;
}

function App() {
  const route = useRoute();
  const [problem, setProblem] = useState(false);
  const start = () => {
    setProblem(false);
    load().catch(() => setProblem(true));
  };
  useEffect(start, []);
  const tab = route[0] === 'today' || route[0] === 'year' ? route[0] : 'goals';
  const form = route[0] === 'new' || route[0] === 'edit';

  return (
    <>
      <div class="bg">
        <img src="./bg-main.jpg" alt="" />
      </div>
      {problem ? (
        <main>
          <Header over="Reach" lines={['Записи не открылись.', 'Они остались в телефоне.']} />
          <section class="card">
            <p class="plain">Закрой приложение полностью и открой снова или попробуй ещё раз здесь.</p>
            <button type="button" class="main" onClick={start}>
              Попробовать ещё раз
            </button>
          </section>
        </main>
      ) : (
        <Screen key={route.join('/')} route={route} />
      )}
      {!form && (
        <nav aria-label="Разделы">
          {TABS.map(([key, name, icon]) => (
            <button type="button" key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => go(key)}>
              <i>
                <Icon name={icon} />
              </i>
              <span>{name}</span>
            </button>
          ))}
        </nav>
      )}
    </>
  );
}

if (import.meta.env.PROD) void keepFresh();
render(<App />, document.getElementById('app')!);
