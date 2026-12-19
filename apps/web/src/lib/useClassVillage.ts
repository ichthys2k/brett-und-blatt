import type { ClassView } from '@brett-und-blatt/online';
import { useCallback, useEffect, useRef, useState } from 'react';
import { classAct, loadClasses } from './classes';
import { mayEnterVillage, readPendingVillage } from './klassendorf';

/** So oft fragt das Klassendorf die Klassenansicht ab (Tische am Schwarzen Brett). */
export const VILLAGE_POLL_MS = 20_000;

export interface ClassVillage {
  /** `loading`: noch unbekannt; `member`: Mitglied der Klasse; `denied`: kein Mitglied dieser Klasse. */
  status: 'loading' | 'member' | 'denied';
  classCode: string | null;
  view: ClassView | null;
  refresh: () => Promise<void>;
}

/**
 * Findet die Klasse zum Klassendorf `code` unter den Klassen dieses Geräts (oder aus dem Merkzettel der Leitung, die es gerade anlegt)
 * und hält deren Ansicht frisch. Ohne passende Klasse, in der man Mitglied ist, ist der Zugang verwehrt.
 */
export function useClassVillage(code: string | undefined, active: boolean): ClassVillage {
  const [state, setState] = useState<Omit<ClassVillage, 'refresh'>>({ status: 'loading', classCode: null, view: null });
  const classRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    if (!code || !active) return;
    const pending = readPendingVillage();
    const fresh = pending && pending.room === code ? pending : null;
    const candidates = [...new Set([classRef.current, fresh?.classCode, ...loadClasses().map((c) => c.code)].filter((c): c is string => Boolean(c)))];
    for (const classCode of candidates) {
      const reply = await classAct(classCode, 'view');
      if (!reply.ok || !mayEnterVillage(reply.view, code, fresh)) continue;
      classRef.current = classCode;
      setState({ status: 'member', classCode, view: reply.view });
      return;
    }
    setState((prev) => (prev.status === 'member' ? prev : { status: 'denied', classCode: null, view: null }));
  }, [active, code]);

  useEffect(() => {
    if (!active || !code) return;
    void load();
    const timer = window.setInterval(() => void load(), VILLAGE_POLL_MS);
    return () => window.clearInterval(timer);
  }, [active, code, load]);

  return { ...state, refresh: load };
}

