import { classGoalById, type ClassGoalDef, type ClassGoalView } from '@brett-und-blatt/online';
import { useEffect, useState } from 'react';
import { classAct, loadClasses } from './classes';
import { pollWhileVisible } from './pollVisible';

/** Das Klassenziel einer Klasse des aktiven Passes (#857). */
export interface ClassGoalInfo {
  code: string;
  className: string;
  goal: ClassGoalView;
  def: ClassGoalDef;
}

/** So oft fragt die Seite bei den Klassen nach dem Fortschritt (ms). */
const REFRESH_MS = 120_000;

/**
 * Die Klassenziele aller Klassen des Passes, solange die Komponente da ist; fragt beim Einhängen und dann jede Minute nach
 * (`view`, kein Schreiben). Klassen ohne Ziel oder mit abgeschaltetem Brezelbach fehlen.
 */
export function useClassGoals(): ClassGoalInfo[] {
  const [goals, setGoals] = useState<ClassGoalInfo[]>([]);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const found: ClassGoalInfo[] = [];
      for (const c of loadClasses()) {
        const reply = await classAct(c.code, 'view');
        if (!reply.ok || !reply.view.goal || reply.view.brezelbach === false) continue;
        const def = classGoalById(reply.view.goal.id);
        if (def) found.push({ code: c.code, className: reply.view.name, goal: reply.view.goal, def });
      }
      if (!cancelled) setGoals(found);
    };
    void load();
    const stop = pollWhileVisible(() => void load(), REFRESH_MS);
    return () => {
      cancelled = true;
      stop();
    };
  }, []);
  return goals;
}
