/*
 * Lädt und sichert die Fabrik im Gelände (#2577, Etappe D4): zuerst den Stand lesen und die Zeit seither nachholen, erst dann
 * sichern. Gesichert wird gleich nach einem Umbau (bei mehreren höchstens alle zwei Sekunden), alle 30 Sekunden und beim
 * Verlassen. Gleich deshalb, weil ein Schreiben erst beim Entladen der Seite oft nicht mehr fertig wird. Nur ein Fenster darf schreiben.
 */
import { changedEntries, loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, digPlace, holeSpielWelt, type Welt } from '@brett-und-blatt/world-mutschelbach';
import { useEffect, useState } from 'react';
import { WorksiteStore } from '../../lib/worksiteStore';
import { FactorySaver, GREETING, SAVE_ID, TROUBLE_TEXT, advanceWorks, awayText, locks, openSession, type Trouble } from './persist';
import { Runner } from './runner';
import { fullWorks } from './works';

/** So lange liegen mindestens zwischen zwei Sicherungen nach Umbauten. */
const BETWEEN_MS = 2000;
const EVERY_MS = 30_000;
/** Kürzere Pausen im Hintergrund verfallen, damit „Zurück“ erhalten bleibt. */
const AWAY_FROM_MS = 60_000;
/** So lange darf die Seite davor noch zu Ende schreiben (Neuladen), bevor sie als zweites Fenster gilt. */
const LOCK_WAIT_MS = 2000;

/** `null`: Ein anderes Fenster hat die Fabrik offen. Sonst gibt der Aufruf die Sperre wieder frei. */
function lockAlone(gone: AbortSignal): Promise<(() => void) | null> {
  if (!navigator.locks) return Promise.resolve(() => undefined);
  return new Promise((resolve) => {
    navigator.locks
      .request(`brett-und-blatt:fabrik-gelaende:${SAVE_ID}`, { signal: AbortSignal.any([gone, AbortSignal.timeout(LOCK_WAIT_MS)]) },
        () => new Promise<void>((free) => resolve(free)))
      .catch(() => resolve(null));
  });
}

export interface Loaded {
  welt: Welt;
  runner: Runner;
  /** Steigt, wenn nach einer Pause eine neu gerechnete Fabrik die alte ablöst. */
  generation: number;
}

/** `ready`: Die Grafik geht. `full`: volle Fabrik zum Messen, ohne Ablage. `note`: was oben steht, solange nichts anderes anliegt. */
export function useFactorySave(ready: boolean, full: boolean): { loaded: Loaded | null; note: string } {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [note, setNote] = useState(GREETING);

  useEffect(() => {
    if (!ready) return undefined;
    const gone = new AbortController();
    let leave: (() => void) | null = null;

    const begin = async () => {
      const welt = holeSpielWelt();
      // Die Höhen ohne Abbau: In der offenen Welt zeigt das Relief sonst schon die Fabrik selbst.
      const ground = digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt);
      if (full) {
        setNote('Volle Fabrik zum Messen: Hier wird nichts gespeichert.');
        setLoaded({ welt, runner: new Runner(fullWorks(ground)), generation: 0 });
        return;
      }
      const release = await lockAlone(gone.signal);
      const store = new WorksiteStore(SAVE_ID, { save: saveWorksite, load: (saved) => loadWorksite(saved, DIG_VERSIONS), changes: changedEntries });
      const read = await store.load();
      if (gone.signal.aborted) return release?.();

      const session = openSession(read, release !== null, ground, Date.now());
      const locked = session.trouble !== null && locks(session.trouble);
      let runner = new Runner(session.works, locked ? TROUBLE_TEXT[session.trouble!] : null);
      let generation = 0;
      let shown: Trouble | null = session.trouble;
      let soon = 0;
      let seen = 0;
      let written = 0;
      let hiddenAt: number | null = document.visibilityState === 'hidden' ? Date.now() : null;

      const report = (trouble: Trouble | null) => {
        if (trouble === shown) return;
        shown = trouble;
        setNote(trouble ? TROUBLE_TEXT[trouble] : GREETING);
        if (trouble && locks(trouble)) runner.lock(TROUBLE_TEXT[trouble]);
      };
      const saver = new FactorySaver(locked || !read.ok ? null : store, session.worksite, session.stored, report);
      // Im Hintergrund ruht die Fabrik; was dort gesichert würde, gälte fälschlich als gerechnet.
      const persist = () => {
        window.clearTimeout(soon);
        soon = 0;
        if (hiddenAt !== null) return;
        written = Date.now();
        void saver.save(runner.works, runner.changes, written);
      };
      const watch = () => runner.subscribe(() => {
        if (runner.changes === seen) return;
        seen = runner.changes;
        if (!soon) soon = window.setTimeout(persist, Math.max(0, written + BETWEEN_MS - Date.now()));
      });
      let unwatch = watch();

      const visibility = () => {
        if (document.visibilityState === 'hidden') {
          persist();
          hiddenAt ??= Date.now();
          return;
        }
        const since = hiddenAt;
        hiddenAt = null;
        if (since === null || runner.locked || Date.now() - since < AWAY_FROM_MS) return;
        const works = advanceWorks(runner.works, ground, since, Date.now());
        if (!works) return;
        unwatch();
        runner = new Runner(works);
        seen = 0;
        unwatch = watch();
        setNote(shown ? TROUBLE_TEXT[shown] : awayText(Date.now() - since));
        setLoaded({ welt, runner, generation: ++generation });
      };
      const timer = window.setInterval(persist, EVERY_MS);
      window.addEventListener('pagehide', persist);
      document.addEventListener('visibilitychange', visibility);
      leave = () => {
        persist();
        window.clearInterval(timer);
        window.removeEventListener('pagehide', persist);
        document.removeEventListener('visibilitychange', visibility);
        unwatch();
        // Erst wenn alles geschrieben ist, darf ein anderes Fenster ran.
        void saver.settled().finally(() => release?.());
      };
      setNote(session.trouble ? TROUBLE_TEXT[session.trouble] : awayText(session.awayMs));
      setLoaded({ welt, runner, generation });
    };

    // Erst nach dem ersten Bild, sonst bliebe die Seite leer, solange die Landschaft entsteht.
    const start = window.setTimeout(() => void begin(), 30);
    return () => {
      window.clearTimeout(start);
      gone.abort();
      leave?.();
      setLoaded(null);
    };
  }, [ready, full]);

  return { loaded, note };
}
