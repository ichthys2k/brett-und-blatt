import type { StepResult } from './passDeleteState';

/*
 * Ablauf von „Pass überall löschen“ (#2574), rein und ohne Browser: Schritte nacheinander. Was fehlschlägt, bleibt offen und
 * läuft beim nächsten Versuch wieder. Schritte mit `needsAll` (Sicherungen, Daten auf dem Gerät) laufen erst, wenn alles davor
 * geklappt hat: Sonst fehlte dem zweiten Versuch der Pass.
 */

export interface DeletionStep {
  id: string;
  label: string;
  needsAll?: boolean;
  /** Wirft mit einer verständlichen Meldung, wenn der Schritt nicht (ganz) geklappt hat. Muss wiederholbar sein. */
  run: () => Promise<string | void>;
}

export async function runSteps(steps: readonly DeletionStep[], before: readonly StepResult[], onChange: (results: StepResult[]) => void): Promise<StepResult[]> {
  const results: StepResult[] = steps.map((step) => before.find((r) => r.id === step.id && r.status === 'ok') ?? { id: step.id, label: step.label, status: 'offen' });
  onChange([...results]);
  for (const [index, step] of steps.entries()) {
    if (results[index]!.status === 'ok') continue;
    if (step.needsAll && results.slice(0, index).some((r) => r.status !== 'ok')) {
      results[index] = { id: step.id, label: step.label, status: 'offen', message: 'Kommt dran, sobald alles davor geklappt hat.' };
    } else {
      try {
        const message = await step.run();
        results[index] = { id: step.id, label: step.label, status: 'ok', ...(message ? { message } : {}) };
      } catch (error) {
        results[index] = { id: step.id, label: step.label, status: 'fehler', message: error instanceof Error && error.message ? error.message : 'Das hat nicht geklappt.' };
      }
    }
    onChange([...results]);
  }
  return results;
}
