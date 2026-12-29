/** Fensterschloss für alles, was nur ein Fenster sichern darf (Web Locks). */

/** So lange darf die Seite davor noch zu Ende schreiben (Neuladen), bevor sie als zweites Fenster gilt. */
const LOCK_WAIT_MS = 2000;

/**
 * `null`: Ein anderes Fenster hat es. Sonst gibt der Aufruf das Schloss wieder frei – erst, wenn alles geschrieben ist. Ohne Web
 * Locks gilt jedes Fenster als einziges, dann warnt erst die Ablage.
 */
export function lockAlone(name: string, gone: AbortSignal): Promise<(() => void) | null> {
  if (!navigator.locks) return Promise.resolve(() => undefined);
  return new Promise((resolve) => {
    navigator.locks
      .request(name, { signal: AbortSignal.any([gone, AbortSignal.timeout(LOCK_WAIT_MS)]) }, () => new Promise<void>((free) => resolve(free)))
      .catch(() => resolve(null));
  });
}
