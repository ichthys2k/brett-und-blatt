import { useCallback, useEffect, useRef, useState } from 'react';
import { useFeature } from '../../lib/features';
import { passBook } from '../../lib/passes';
import { GAME_SERVER } from '../../lib/server';
import { storage } from '../../lib/storage';
import { pullWorldKeys } from '../../lib/worldKeysSync';
import { localWorldChanged, syncWorld, type WorldSyncResult } from '../../lib/worldSync';
import { worldSyncServer } from '../../lib/worldSyncServer';

/** So lange wartet die Welt beim Öffnen höchstens auf den Stand vom Server. */
const OPEN_WAIT_MS = 8000;
const PUSH_EVERY_MS = 30_000;
const NOTE_MS = 20_000;

/** Laufen Abgleiche nacheinander: nie zwei zugleich auf demselben Speicher. */
let queue: Promise<unknown> = Promise.resolve();
export function inWorldQueue<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  return run;
}

/** `''`: Auf diesem Gerät ist noch kein Pass eingetragen, der Passschlüssel gilt trotzdem schon. */
const passId = (): string => passBook.activeId() ?? '';
export const worldSyncPass = (): string | null => (GAME_SERVER && storage.loadPassKey() && !passBook.activeIsGuest() ? passId() : null);

/** Ein vollständiger Abgleich; `null` ohne Pass. */
export async function runWorldSync(mayReplace?: () => boolean): Promise<WorldSyncResult | null> {
  const pass = worldSyncPass();
  if (pass === null) return null;
  return inWorldQueue(async () => {
    // Zuerst die Schlüssel: sonst entstünde neben der Welt-Kiste des anderen Geräts eine zweite.
    if (!(await pullWorldKeys()) || passId() !== pass) return { replaced: false, offline: true };
    try {
      return await syncWorld(worldSyncServer(), { pass, ...(mayReplace ? { mayReplace } : {}) });
    } catch {
      return { replaced: false, note: 'Der Speicher dieses Geräts ist voll. Die Welt wurde nicht abgeglichen.' };
    }
  });
}

/**
 * Gleicht Klötzchenland (nur allein, nicht im Raum) mit den Welt-Plätzen ab: beim Öffnen, bevor die Bühne den Speicher liest,
 * danach beim Spielen und beim Verlassen. `ready` sagt, ob die Bühne starten darf; `onReplaced` baut sie neu auf.
 */
export function useWorldSync(worldId: string, code: string | null | undefined, onReplaced: () => void): { ready: boolean; note: string } {
  const on = useFeature('welten-speichern');
  const active = on && worldId === 'kloetzchenland' && !code && worldSyncPass() !== null;
  const [opened, setOpened] = useState(false);
  const [note, setNote] = useState('');
  const replaced = useRef(onReplaced);
  replaced.current = onReplaced;

  // Der Hinweis steht eine Weile in der Ortsanzeige und geht dann von selbst.
  useEffect(() => {
    if (!note) return undefined;
    const timer = window.setTimeout(() => setNote(''), NOTE_MS);
    return () => window.clearTimeout(timer);
  }, [note]);

  const apply = useCallback((result: WorldSyncResult | null) => {
    if (result?.note) setNote(result.note);
  }, []);

  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    let waiting = true;
    const open = () => {
      waiting = false;
      if (alive) setOpened(true);
    };
    const timer = window.setTimeout(open, OPEN_WAIT_MS);
    // Nach Ablauf der Wartezeit baut die Bühne schon: dann nichts mehr ersetzen.
    void runWorldSync(() => alive && waiting).then((result) => {
      apply(result);
      open();
    });

    const push = () => {
      if (!waiting && localWorldChanged()) void runWorldSync(() => false).then(apply);
    };
    const interval = window.setInterval(push, PUSH_EVERY_MS);
    const visibility = () => {
      if (document.visibilityState === 'hidden') return push();
      // Zurück im Vordergrund: Hat ein anderes Gerät weitergebaut, die Welt neu aufbauen.
      if (!waiting) {
        void runWorldSync(() => alive && document.visibilityState === 'visible').then((result) => {
          apply(result);
          if (alive && result?.replaced) replaced.current();
        });
      }
    };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', visibility);
      if (localWorldChanged()) void runWorldSync(() => false);
      setOpened(false);
    };
  }, [active, apply]);

  return { ready: !active || opened, note };
}
