import { useEffect, useState } from 'preact/hooks';
import { dayOf } from './domain/dates.ts';
import { assemble, changes, emptyState, openDay } from './domain/records.ts';
import type { Day, State } from './domain/types.ts';
import { readAll, writeAll } from './store.ts';

let current: State | null = null;
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());

export const today = (): Day => dayOf(new Date());

export async function load(): Promise<void> {
  const saved = assemble(await readAll());
  const next = openDay(saved ?? emptyState(today()), today());
  await writeAll(changes(saved, next));
  current = next;
  tell();
}

/**
 * The only way to change anything. The screen shows the change after it is really in the phone;
 * false means nothing was saved and nothing on the screen has changed.
 */
export function update(change: (s: State, today: Day) => State): Promise<boolean> {
  const run = queue.then(async () => {
    if (!current) return false;
    const next = change(current, today());
    try {
      await writeAll(changes(current, next));
    } catch {
      return false;
    }
    current = next;
    tell();
    return true;
  });
  queue = run.catch(() => undefined);
  return run;
}

export function useData(): State | null {
  const [, redraw] = useState(0);
  useEffect(() => {
    const f = () => redraw((n) => n + 1);
    listeners.add(f);
    // The app can sleep for days: a new day has to open when it comes back.
    const wake = () => {
      if (document.visibilityState === 'visible') void update((s, t) => openDay(s, t)).then(f);
    };
    document.addEventListener('visibilitychange', wake);
    return () => {
      listeners.delete(f);
      document.removeEventListener('visibilitychange', wake);
    };
  }, []);
  return current;
}

/** Screens live in the address after #, so the swipe back works by itself. */
export function useRoute(): string[] {
  const read = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const f = () => setRoute(read());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return route;
}

let depth = 0;
export function go(to: string, replace = false): void {
  if (replace) location.replace(`#/${to}`);
  else {
    depth += 1;
    location.hash = `#/${to}`;
  }
}
/** Back to where the person came from; after a restart there is nowhere, so to the given screen. */
export function back(to: string): void {
  if (depth > 0) {
    depth -= 1;
    history.back();
  } else go(to, true);
}
