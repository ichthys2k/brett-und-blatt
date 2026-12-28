/** Lädt und sichert den Stand einer Probe. Gesichert wird gleich nach dem Loslassen, beim Graben jede Sekunde und beim Verlassen. */
import { DigWork, type WorkPlace } from '@brett-und-blatt/graben';
import { loadWorksite, saveWorksite, changedEntries, type Worksite } from '@brett-und-blatt/werkort';
import type { WorldVersions } from '@brett-und-blatt/gelaende';
import { useCallback, useEffect, useRef, useState } from 'react';
import { WorksiteStore, type SaveOutcome } from '../../lib/worksiteStore';

const SAVE_MS = 1000;

/** `foreign`: In einem anderen Fenster offen oder dort geändert. `unreadable`: Der Stand bleibt unberührt liegen. */
export type SaveState = 'loading' | 'ok' | 'foreign' | 'unreadable' | Exclude<SaveOutcome, 'saved' | 'foreign'>;

/** Wo gegraben wird und unter welcher Kennung der Stand liegt; muss über alle Aufrufe dasselbe Objekt sein. */
export interface DigSource {
  id: string;
  world: WorldVersions;
  place: WorkPlace;
  fresh(): Worksite;
  /** Ergänzt einem älteren Stand, was es inzwischen gibt. */
  upgrade?(saved: Worksite): Worksite;
}

/** So lange darf die Seite davor noch aufräumen (Neuladen), bevor sie als zweites Fenster gilt. */
const LOCK_WAIT_MS = 2000;

/** Nur ein Fenster darf sichern. Ohne Web Locks gilt jedes als einziges, dann warnt erst die Ablage. */
function lockAlone(id: string, gone: AbortSignal): Promise<boolean> {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    navigator.locks
      .request(`brett-und-blatt:graben:${id}`, { signal: AbortSignal.any([gone, AbortSignal.timeout(LOCK_WAIT_MS)]) }, () => {
        resolve(true);
        return new Promise<void>((free) => {
          if (gone.aborted) free();
          else gone.addEventListener('abort', () => free());
        });
      })
      .catch(() => resolve(false));
  });
}

/** Liegt unter dieser Kennung ein Stand, der sich öffnen lässt? */
export async function hasWorksite(id: string, world: WorldVersions): Promise<boolean> {
  const read = await new WorksiteStore(id, { save: saveWorksite, load: (saved) => loadWorksite(saved, world), changes: changedEntries }).load();
  return read.ok && read.worksite !== null;
}

/** `null`: Das Gelände wird noch gebaut. */
export function useDigSave(source: DigSource | null): { work: DigWork | null; state: SaveState; restart: () => void } {
  const [work, setWork] = useState<DigWork | null>(null);
  const [state, setState] = useState<SaveState>('loading');
  const store = useRef<WorksiteStore | null>(null);
  const latest = useRef<{ work: DigWork; saved: number } | null>(null);

  const save = useCallback(async () => {
    const now = latest.current;
    if (!store.current || !now || now.work.changes === now.saved) return;
    now.saved = now.work.changes;
    const outcome = await store.current.save(now.work.snapshot());
    if (outcome === 'saved') return setState('ok');
    setState(outcome);
    if (outcome === 'foreign') store.current = null;
    // Beim nächsten Mal noch einmal versuchen.
    else now.saved = -1;
  }, []);

  useEffect(() => {
    if (!source) return undefined;
    const gone = new AbortController();
    const begin = (worksite: Worksite, next: SaveState) => {
      const fresh = new DigWork(worksite, source.place);
      latest.current = { work: fresh, saved: fresh.changes };
      setWork(fresh);
      setState(next);
    };
    void (async () => {
      const alone = await lockAlone(source.id, gone.signal);
      const opened = new WorksiteStore(source.id, {
        save: saveWorksite, load: (saved) => loadWorksite(saved, source.world), changes: changedEntries,
      });
      const read = await opened.load();
      if (gone.signal.aborted) return;
      if (!read.ok) return begin(source.fresh(), read.reason === 'blocked' ? 'blocked' : 'unreadable');
      if (alone) store.current = opened;
      begin(read.worksite ? (source.upgrade?.(read.worksite) ?? read.worksite) : source.fresh(), alone ? 'ok' : 'foreign');
    })();
    const timer = window.setInterval(() => void save(), SAVE_MS);
    const now = () => void save();
    // Loslassen beendet das Graben: gleich sichern, dann kostet auch ein sofortiges Neuladen nichts.
    const events = ['pointerup', 'keyup', 'pagehide'] as const;
    for (const name of events) window.addEventListener(name, now);
    document.addEventListener('visibilitychange', now);
    return () => {
      window.clearInterval(timer);
      for (const name of events) window.removeEventListener(name, now);
      document.removeEventListener('visibilitychange', now);
      void save();
      gone.abort();
      store.current = null;
    };
  }, [save, source]);

  const restart = useCallback(() => {
    if (!source) return;
    const fresh = new DigWork(source.fresh(), source.place);
    latest.current = { work: fresh, saved: -1 };
    setWork(fresh);
    void save();
  }, [save, source]);

  return { work, state, restart };
}
