/*
 * Lädt und sichert die Fabrik im Gelände (#2577, Etappe D4): zuerst den Stand lesen und die Zeit seither nachholen, erst dann
 * sichern. Gesichert wird gleich nach einem Umbau (bei mehreren höchstens alle zwei Sekunden), alle 30 Sekunden und beim
 * Verlassen. Gleich deshalb, weil ein Schreiben erst beim Entladen der Seite oft nicht mehr fertig wird. Nur ein Fenster darf schreiben.
 */
import { DIG_VERSIONS, digPlace, holeSpielWelt, type Welt } from '@brett-und-blatt/world-mutschelbach';
import { restoreWorks } from '@brett-und-blatt/fabrik-gelaende/save';
import { useEffect, useRef, useState } from 'react';
import { removeBeside, scopeOf } from '../../lib/factoryStore';
import { setGrowOwner } from '../../lib/growStore';
import { purgeWorksite } from '../../lib/worksiteStore';
import { FactorySaver, GREETING, TROUBLE_TEXT, advanceWorks, awayText, locks, openSession, type Trouble } from './persist';
import { Runner } from './runner';
import { deliveryAsked, openSolo, type SoloPort } from './soloFactory';
import { fullWorks, type Works } from '@brett-und-blatt/fabrik-gelaende/works';

/** So lange liegen mindestens zwischen zwei Sicherungen nach Umbauten. */
const BETWEEN_MS = 2000;
const EVERY_MS = 30_000;
/** Kürzere Pausen im Hintergrund verfallen, damit „Zurück“ erhalten bleibt. */
const AWAY_FROM_MS = 60_000;

export interface Loaded {
  welt: Welt;
  runner: Runner;
  /** Steigt, wenn nach einer Pause eine neu gerechnete Fabrik die alte ablöst. */
  generation: number;
  /** Entfernt einen selbst angelegten Bauplatz samt allem darauf; `false`, wenn nichts geschehen ist. Fehlt ohne Ablage. */
  remove?: (siteId: number) => Promise<boolean>;
  /** Unter welchem Namen Gleise und Starthilfe dieser Fabrik liegen. Fehlt beim gemeinsamen Stand mit dem Graben. */
  scope?: string;
  /** „Neu anfangen“: löscht nur diese Fabrik samt Gleisen und Merkern und lädt die Seite neu; `false`, wenn nichts geschehen ist. */
  restart?: () => Promise<boolean>;
}

/** `ready`: Die Grafik geht. `full`: volle Fabrik zum Messen, ohne Ablage. `note`: was oben steht, solange nichts anderes anliegt. `open`: der gemeinsame Stand mit dem Graben statt der eigenen Fabrik des Passes, über alle Aufrufe dieselbe Funktion. `onRemoved`: Der Platz mit dieser Nummer ist entfernt, die späteren rücken auf. */
export function useFactorySave(ready: boolean, full: boolean, open: (gone: AbortSignal) => Promise<SoloPort> = openSolo, onRemoved?: (area: number) => void): { loaded: Loaded | null; note: string } {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [note, setNote] = useState(GREETING);
  const removed = useRef(onRemoved);
  removed.current = onRemoved;

  useEffect(() => {
    if (!ready) return undefined;
    const gone = new AbortController();
    let leave: (() => void) | null = null;

    const begin = async () => {
      const delivery = deliveryAsked();
      const welt = holeSpielWelt();
      // Die Höhen ohne Abbau: In der offenen Welt zeigt das Relief sonst schon die Fabrik selbst.
      const ground = digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt);
      if (full) {
        setNote('Volle Fabrik zum Messen: Hier wird nichts gespeichert.');
        setLoaded({ welt, runner: new Runner(fullWorks(ground)), generation: 0 });
        return;
      }
      const store = await open(gone.signal);
      const read = await store.load();
      if (gone.signal.aborted) return store.release();

      setGrowOwner(store.id);
      const session = openSession(read, store.alone, ground, Date.now(), store.id, delivery);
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

      /** Die neu gerechnete Fabrik löst die alte ab. */
      const replace = (works: Works, text: string) => {
        unwatch();
        runner = new Runner(works);
        seen = 0;
        unwatch = watch();
        setNote(shown ? TROUBLE_TEXT[shown] : text);
        setLoaded({ welt, runner, generation: ++generation, remove, ...own });
      };
      const remove = async (siteId: number): Promise<boolean> => {
        const area = runner.works.hills.findIndex((hill) => hill.area.spec.id === siteId);
        if (area < 2 || runner.locked !== null) return false;
        const bare = await saver.without(runner.works, siteId, ground, Date.now());
        if (!bare) return false;
        // Auch wenn die Seite inzwischen verlassen ist: Was der Platz an Nummern hielt, muss mit.
        removed.current?.(area);
        if (gone.signal.aborted) return true;
        const restored = restoreWorks(bare, ground, DIG_VERSIONS);
        if (restored.ok) replace(restored.works, 'Der Bauplatz ist entfernt.');
        else window.location.reload();
        return true;
      };

      const { id } = store;
      const restart = async (): Promise<boolean> => {
        if (id === undefined || runner.locked !== null || !(await saver.clear(() => purgeWorksite(id)))) return false;
        runner.lock('Die Fabrik beginnt neu.');
        const { localStorage } = window;
        removeBeside({ remove: (key) => localStorage.removeItem(key), keys: () => Object.keys(localStorage) }, id);
        window.location.reload();
        return true;
      };
      const own = id === undefined ? {} : { scope: scopeOf(id), restart };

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
        if (works) replace(works, awayText(Date.now() - since));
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
        void saver.settled().finally(() => store.release());
      };
      setNote(session.trouble ? TROUBLE_TEXT[session.trouble] : awayText(session.awayMs));
      setLoaded({ welt, runner, generation, remove, ...own });
    };

    // Erst nach dem ersten Bild, sonst bliebe die Seite leer, solange die Landschaft entsteht.
    const start = window.setTimeout(() => void begin(), 30);
    return () => {
      window.clearTimeout(start);
      gone.abort();
      leave?.();
      setGrowOwner();
      setLoaded(null);
    };
  }, [ready, full, open]);

  return { loaded, note };
}
