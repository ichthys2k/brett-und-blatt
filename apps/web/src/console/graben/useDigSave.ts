/** Lädt und sichert den Stand der Probe. Gesichert wird gleich nach dem Loslassen, beim Graben jede Sekunde und beim Verlassen. */
import { DigWork } from '@brett-und-blatt/graben';
import { loadWorksite, saveWorksite, changedEntries, type Worksite } from '@brett-und-blatt/werkort';
import { useCallback, useEffect, useRef, useState } from 'react';
import { WorksiteStore, type SaveOutcome } from '../../lib/worksiteStore';
import { PROBE_ID, PROBE_WORLD, meadow, meadowStrata, newProbe } from './meadow';

const SAVE_MS = 1000;

/** `foreign`: In einem anderen Fenster offen oder dort geändert. `unreadable`: Der Stand bleibt unberührt liegen. */
export type SaveState = 'loading' | 'ok' | 'foreign' | 'unreadable' | Exclude<SaveOutcome, 'saved' | 'foreign'>;

const dig = (worksite: Worksite): DigWork => new DigWork(worksite, { base: meadow, strata: meadowStrata });

/** So lange darf die Seite davor noch aufräumen (Neuladen), bevor sie als zweites Fenster gilt. */
const LOCK_WAIT_MS = 2000;

/** Nur ein Fenster darf sichern. Ohne Web Locks gilt jedes als einziges, dann warnt erst die Ablage. */
function lockAlone(gone: AbortSignal): Promise<boolean> {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    navigator.locks
      .request(`brett-und-blatt:graben:${PROBE_ID}`, { signal: AbortSignal.any([gone, AbortSignal.timeout(LOCK_WAIT_MS)]) }, () => {
        resolve(true);
        return new Promise<void>((free) => {
          if (gone.aborted) free();
          else gone.addEventListener('abort', () => free());
        });
      })
      .catch(() => resolve(false));
  });
}

export function useDigSave(): { work: DigWork | null; state: SaveState; restart: () => void } {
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
    const gone = new AbortController();
    const begin = (worksite: Worksite, next: SaveState) => {
      const fresh = dig(worksite);
      latest.current = { work: fresh, saved: fresh.changes };
      setWork(fresh);
      setState(next);
    };
    void (async () => {
      const alone = await lockAlone(gone.signal);
      const opened = new WorksiteStore(PROBE_ID, {
        save: saveWorksite, load: (saved) => loadWorksite(saved, PROBE_WORLD), changes: changedEntries,
      });
      const read = await opened.load();
      if (gone.signal.aborted) return;
      if (!read.ok) return begin(newProbe(), read.reason === 'blocked' ? 'blocked' : 'unreadable');
      if (alone) store.current = opened;
      begin(read.worksite ?? newProbe(), alone ? 'ok' : 'foreign');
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
  }, [save]);

  const restart = useCallback(() => {
    const fresh = dig(newProbe());
    latest.current = { work: fresh, saved: -1 };
    setWork(fresh);
    void save();
  }, [save]);

  return { work, state, restart };
}
