/**
 * A new version is downloaded in the background and takes over by itself, but never while
 * something is being filled in: at once if the screen has not been touched yet, otherwise
 * when the app is put away.
 */
export async function keepFresh(): Promise<void> {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  let touched = false;
  addEventListener('pointerdown', () => (touched = true), { once: true });
  const busy = () => /^#\/(new|edit)/.test(location.hash) || !!document.querySelector('.sheet');

  // The very first worker also takes control, and there is nothing to reload then.
  let had = !!sw.controller;
  sw.addEventListener('controllerchange', () => {
    if (had) location.reload();
    had = true;
  });

  const reg = await sw.register('./sw.js').catch(() => null);
  if (!reg) return;
  const apply = () => {
    if (sw.controller && !busy()) reg.waiting?.postMessage('go');
  };
  apply();
  reg.addEventListener('updatefound', () => {
    const next = reg.installing;
    next?.addEventListener('statechange', () => {
      if (next.state === 'installed' && !touched) apply();
    });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') apply();
    // An app that is never closed would not look for updates by itself.
    else reg.update().catch(() => undefined);
  });
}
