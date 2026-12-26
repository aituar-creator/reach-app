export type Saved = 'shared' | 'downloaded' | 'cancelled' | 'failed';

/** Opens the iPhone share sheet with a file, where «Сохранить в Файлы» is one of the choices. */
export async function saveCopy(data: unknown, now = new Date()): Promise<Saved> {
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const file = new File([JSON.stringify(data, null, 1)], `reach-${day}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}
