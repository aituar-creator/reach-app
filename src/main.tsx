import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { saveCopy, type Saved } from './backup';
import { watchScroll } from './smooth';
import { keepForever, read, write } from './store';
import './styles.css';

/** Stage 1 only: this screen checks the phone, it is not part of the app. */
interface Trial {
  format: 1;
  tick: boolean;
  tickAt: string | null;
  opens: number;
  firstOpen: string;
}

const KEY = 'trial';
const fromIcon =
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const when = (iso: string) =>
  new Date(iso).toLocaleString('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

const COPY: Record<Saved, string> = {
  shared: 'Файл передан. Проверь, что он лежит в «Файлах».',
  downloaded: 'Файл скачан. Проверь папку «Загрузки».',
  cancelled: 'Копия не сохранена.',
  failed: 'Не получилось создать файл. Попробуй ещё раз.',
};

const Icon = ({ d, size = 21 }: { d: string; size?: number }) => (
  <svg
    aria-hidden="true"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path d={d} />
  </svg>
);
const TABS = [
  ['Сегодня', 'M4 11.2 12 4.5l8 6.7V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z'],
  ['Цели', 'M6 21V4M6 5h11.5L15 8.8l2.5 3.7H6'],
  ['Год', 'M4 4h6.3v6.3H4zM13.7 4H20v6.3h-6.3zM4 13.7h6.3V20H4zM13.7 13.7H20V20h-6.3z'],
] as const;

function App({ start, broken }: { start: Trial; broken: boolean }) {
  const [data, setData] = useState(start);
  const [failed, setFailed] = useState(broken);
  const [forever, setForever] = useState<boolean>();
  const [offline, setOffline] = useState(false);
  const [dense, setDense] = useState(false);
  const [frames, setFrames] = useState<[number, number]>();
  const [copy, setCopy] = useState<Saved>();
  const [soon, setSoon] = useState(false);

  useEffect(() => {
    void keepForever().then(setForever);
    // Only the built app has a service worker; "ready" never settles without one.
    void navigator.serviceWorker?.ready.then(() => setOffline(true));
  }, []);
  useEffect(() => {
    setFrames(undefined);
    return watchScroll((late, all) => setFrames([late, all]));
  }, [dense]);
  useEffect(() => {
    document.documentElement.classList.toggle('dense', dense);
  }, [dense]);

  const save = (next: Trial) => {
    setData(next);
    write(KEY, next).then(
      () => setFailed(false),
      () => setFailed(true),
    );
  };

  return (
    <>
      <div class="bg">
        <img src="./bg-main.jpg" alt="" />
      </div>
      <main>
        <header>
          <p>Reach 2027 · Проба</p>
          <h1>
            Проверяем телефон.<span>Одна галочка.</span>
          </h1>
          <p>Открытий: {data.opens}</p>
        </header>

        {!fromIcon && (
          <section class="card">
            <div class="cap">
              <h2>Сначала иконка</h2>
              <span class="pill">Safari</span>
            </div>
            <p class="note">
              Открой меню страницы и нажми «Поделиться», «Показать больше», «Добавить на экран „Домой“». Дальше заходи с
              иконки: отметки из Safari туда не переходят.
            </p>
          </section>
        )}

        <section class="card">
          <div class="cap">
            <h2>Сохранение</h2>
            <span class="pill">{data.tick ? 'Отмечено' : 'Пусто'}</span>
          </div>
          <button
            type="button"
            class="act"
            aria-pressed={data.tick}
            onClick={() => save({ ...data, tick: !data.tick, tickAt: data.tick ? null : new Date().toISOString() })}
          >
            <span>
              <b>Пробная галочка</b>
              <small>{data.tickAt ? when(data.tickAt) : 'Отметь и перезапусти приложение'}</small>
            </span>
            <span class="dot">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="#1B2947" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3.5 9.5l3.7 3.7 7.3-8" />
              </svg>
            </span>
          </button>
          {failed && (
            <>
              <p role="alert" class="alert">
                Не сохранилось. Отметка осталась на экране, попробуй ещё раз.
              </p>
              <button type="button" class="main" onClick={() => save(data)}>
                Сохранить ещё раз
              </button>
            </>
          )}
        </section>

        <section class="card">
          <div class="cap">
            <h2>Что видит приложение</h2>
          </div>
          <p class="row">
            <span>Открыто</span>
            <span>{fromIcon ? 'с иконки' : 'в Safari'}</span>
          </p>
          <p class="row">
            <span>Без интернета</span>
            <span>{offline ? 'готово' : 'ещё нет'}</span>
          </p>
          <p class="row">
            <span>Хранение</span>
            <span>{forever === undefined ? 'проверяю' : forever ? 'постоянное' : 'обычное'}</span>
          </p>
          <p class="row">
            <span>Первое открытие</span>
            <span>{when(data.firstOpen)}</span>
          </p>
        </section>

        <section class="card">
          <div class="cap">
            <h2>Прокрутка</h2>
            <span class="pill">{dense ? 'Плотные' : 'Стекло'}</span>
          </div>
          <p class="note">Покрути экран вверх и вниз. Потом включи другие карточки и сравни.</p>
          <p class="row">
            <span>Медленных кадров</span>
            <span>{frames ? `${frames[0]} из ${frames[1]}` : 'пока нет'}</span>
          </p>
          <button type="button" class="second" onClick={() => setDense(!dense)}>
            {dense ? 'Вернуть стекло' : 'Плотные карточки'}
          </button>
        </section>

        <section class="card">
          <div class="cap">
            <h2>Копия</h2>
          </div>
          <p class="note">Выбери «Сохранить в Файлах».</p>
          <button type="button" class="main" onClick={() => void saveCopy(data).then(setCopy)}>
            Сохранить копию
          </button>
          {copy && (
            <p class="note" role="status">
              {COPY[copy]}
            </p>
          )}
        </section>

        <section class="card">
          <div class="cap">
            <h2>На солнце</h2>
          </div>
          <p class="row">
            <span>Подпись</span>
            <span>Основной текст</span>
          </p>
          <p class="note">Выйди на свет и прочитай эту строку. Это самый мелкий и бледный текст в приложении.</p>
        </section>
      </main>
      <nav aria-label="Разделы">
        {TABS.map(([name, d], i) => (
          <button type="button" key={name} aria-current={i === 0 ? 'page' : undefined} onClick={() => setSoon(i > 0)}>
            <i>
              <Icon d={d} />
            </i>
            <span>{soon && i > 0 ? 'Позже' : name}</span>
          </button>
        ))}
      </nav>
    </>
  );
}

async function begin() {
  let start: Trial = { format: 1, tick: false, tickAt: null, opens: 0, firstOpen: new Date().toISOString() };
  let broken = false;
  try {
    start = (await read<Trial>(KEY)) ?? start;
    start = { ...start, opens: start.opens + 1 };
    await write(KEY, start);
  } catch {
    broken = true;
  }
  render(<App start={start} broken={broken} />, document.getElementById('app')!);
}

if (import.meta.env.PROD) void navigator.serviceWorker?.register('./sw.js');
void begin();
