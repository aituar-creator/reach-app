import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';

const PATHS = {
  today: 'M4 11.2 12 4.5l8 6.7V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z',
  goals: 'M6 21V4M6 5h11.5L15 8.8l2.5 3.7H6',
  year: 'M4 4h6.3v6.3H4zM13.7 4H20v6.3h-6.3zM4 13.7h6.3V20H4zM13.7 13.7H20V20h-6.3z',
  back: 'M14.5 5.5 8 12l6.5 6.5',
  next: 'M9.5 5.5 16 12l-6.5 6.5',
  close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  clock: 'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 7.5V12l3 2',
  body: 'M7 7v10M17 7v10M4 9.5v5M20 9.5v5M7 12h10',
  business: 'M5.5 8h13a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2zM9 8V5.5h6V8M3.5 13h17',
  study: 'M12 6.5C10 5 7 4.5 3.5 4.8v13.4C7 18 10 18.5 12 20c2-1.5 5-2 8.5-1.8V4.8C17 4.5 14 5 12 6.5zM12 6.5V20',
  other: 'M6 21V4M6 5h11.5L15 8.8l2.5 3.7H6',
  sleep: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z',
} as const;
export type IconName = keyof typeof PATHS;

export const Icon = ({ name, size = 21, width = 1.7 }: { name: IconName; size?: number; width?: number }) => (
  <svg class="icon" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" stroke-width={width}>
    <path d={PATHS[name]} />
  </svg>
);

/** `lines` are the two parts of the headline, `facts` go under it through a slash. */
export function Header(p: { over?: string; back?: { label: string; go: () => void }; lines: [string, string?]; facts?: string[] }) {
  const h1 = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    scrollTo(0, 0);
    // VoiceOver starts reading a new screen from its headline.
    h1.current?.focus({ preventScroll: true });
  }, []);
  return (
    <header>
      {p.back && (
        <button type="button" class="back" aria-label={`Назад: ${p.back.label}`} onClick={p.back.go}>
          <Icon name="back" size={20} />
          {p.back.label}
        </button>
      )}
      {p.over && <p>{p.over}</p>}
      <h1 ref={h1} tabIndex={-1}>
        {p.lines[0]} {p.lines[1] && <span>{p.lines[1]}</span>}
      </h1>
      {p.facts && (
        <p>
          {p.facts.map((f, i) => (
            <>
              {i > 0 && <i aria-hidden="true">/</i>}
              {f}
            </>
          ))}
        </p>
      )}
    </header>
  );
}

export const Cap = ({ title, children }: { title: string; children?: ComponentChildren }) => (
  <div class="cap">
    <h2>{title}</h2>
    {children}
  </div>
);

export const Pill = ({ icon, children }: { icon?: IconName; children: ComponentChildren }) => (
  <span class="pill">
    {icon && <Icon name={icon} size={15} />}
    {children}
  </span>
);

export const PillButton = ({ onClick, children }: { onClick: () => void; children: ComponentChildren }) => (
  <button type="button" class="pillb" onClick={onClick}>
    <span>{children}</span>
  </button>
);

export const Dot = () => (
  <span class="dot">
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 18 18">
      <path d="M3.5 9.5l3.7 3.7 7.3-8" />
    </svg>
  </span>
);

export const Alert = ({ children }: { children: ComponentChildren }) => (
  <p role="alert" class="alert">
    {children}
  </p>
);

/** Slides up from the bottom; closed by the cross, a tap outside, a pull down or Esc. */
export function Sheet({ title, sub, close, children }: { title: string; sub: string; close: () => void; children: ComponentChildren }) {
  const box = useRef<HTMLElement>(null);
  const closing = useRef(false);
  const from = useRef<number | null>(null);

  const leave = () => {
    if (closing.current) return;
    closing.current = true;
    const el = box.current!;
    el.parentElement!.classList.add('out');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(close, still ? 0 : 200);
  };

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const el = box.current!;
    el.focus({ preventScroll: true });
    document.documentElement.classList.add('locked');
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leave();
      if (e.key !== 'Tab') return;
      const all = [...el.querySelectorAll<HTMLElement>('button, input')];
      const first = all[0];
      const last = all.at(-1);
      if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    // The iPhone keyboard covers the page instead of shrinking it, so the sheet is lifted by hand.
    const vv = window.visualViewport;
    const lift = () => {
      const kb = vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0;
      el.style.setProperty('--kb', `${kb > 80 ? kb : 0}px`);
    };
    document.addEventListener('keydown', key);
    vv?.addEventListener('resize', lift);
    vv?.addEventListener('scroll', lift);
    return () => {
      document.documentElement.classList.remove('locked');
      document.removeEventListener('keydown', key);
      vv?.removeEventListener('resize', lift);
      vv?.removeEventListener('scroll', lift);
      before?.focus({ preventScroll: true });
    };
  }, []);

  const pull = (e: TouchEvent, end = false) => {
    const el = box.current!;
    if (from.current === null) return;
    const y = Math.max(0, e.changedTouches[0]!.clientY - from.current);
    el.style.transition = end ? '' : 'none';
    el.style.transform = end ? '' : `translateY(${y}px)`;
    if (end) {
      from.current = null;
      if (y > 70) leave();
    }
  };

  return (
    <div class="over">
      <div class="shade" onClick={leave} />
      <section ref={box} class="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div
          class="grip"
          onTouchStart={(e) => (from.current = (e.target as Element).closest('button') ? null : e.touches[0]!.clientY)}
          onTouchMove={(e) => pull(e)}
          onTouchEnd={(e) => pull(e, true)}
          onTouchCancel={(e) => pull(e, true)}
        >
          <span class="handle" aria-hidden="true" />
          <div class="sheethead">
            <div>
              <h1>{title}</h1>
              <p>{sub}</p>
            </div>
            <button type="button" class="x" aria-label="Закрыть" onClick={leave}>
              <Icon name="close" size={20} />
            </button>
          </div>
        </div>
        {children}
      </section>
    </div>
  );
}
