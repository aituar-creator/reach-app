/** Counts late frames while the page scrolls, to compare glass with solid cards. */
export function watchScroll(report: (late: number, all: number) => void): () => void {
  let late = 0;
  let all = 0;
  let prev = 0;
  let lastMove = 0;
  let id = 0;
  const step = (t: number) => {
    if (prev) {
      all += 1;
      if (t - prev > 25) late += 1;
    }
    prev = t;
    if (performance.now() - lastMove < 150) id = requestAnimationFrame(step);
    else {
      id = 0;
      prev = 0;
      report(late, all);
    }
  };
  const move = () => {
    lastMove = performance.now();
    if (!id) id = requestAnimationFrame(step);
  };
  addEventListener('scroll', move, { passive: true });
  return () => {
    removeEventListener('scroll', move);
    cancelAnimationFrame(id);
  };
}
