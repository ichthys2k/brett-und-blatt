import RAPIER from '@dimforge/rapier3d-compat';

let start: Promise<typeof RAPIER> | null = null;

/**
 * Startet Rapier genau einmal; nur darüber starten, nie über `RAPIER.init()`. Zwei Starts zugleich legen zwei Wasm-Speicher an, und der
 * zweite ersetzt den ersten: Eine Welt, die schon läuft, rechnet dann in fremdem Speicher („unreachable“, Absturz der Seite).
 */
export function ensureRapier(): Promise<typeof RAPIER> {
  start ??= RAPIER.init().then(
    () => RAPIER,
    (error: unknown) => {
      // Etwa ohne Netz: Der nächste Versuch darf neu starten.
      start = null;
      throw error;
    },
  );
  return start;
}
